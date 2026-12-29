import { eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { formatDue } from "../src/challenges/format.ts";
import { challenges, slotLoads, users } from "../src/db/schema.ts";
import { deliverNext, sweep } from "../src/delivery/deliver.ts";
import { setup } from "./helpers.ts";

let ctx: Awaited<ReturnType<typeof setup>>;
let alex: string, sam: string, samId: string;

async function login(username: string) {
  ctx.hevyState.username = username;
  const start = await ctx.app.request("/auth/hevy/start");
  const state = new URL(start.headers.get("location")!).searchParams.get("state");
  const res = await ctx.app.request(`/auth/hevy/callback?code=x&state=${state}`, {
    headers: { cookie: start.headers.getSetCookie()[0]!.split(";")[0]! },
  });
  return res.headers.getSetCookie().find((c) => c.startsWith("session="))!.split(";")[0]!;
}
const get = async (path: string, cookie: string) => (await ctx.app.request(path, { headers: { cookie } })).json();
const post = (path: string, cookie: string, body: unknown = {}) =>
  ctx.app.request(path, { method: "POST", headers: { cookie }, body: JSON.stringify(body) });

async function send(title: string, dueInMinutes = 60, accept = {}): Promise<string> {
  const exercises = [{ templateId: "BENCH", sets: 2, reps: 10, weightKg: 80 }];
  const { id } = await (await post("/api/challenges", alex, { title, message: "Go!", dueInMinutes, exercises })).json();
  const { sent } = await get("/api/challenges", alex);
  const { token } = sent.find((c: { id: string }) => c.id === id).invite;
  const res = await post(`/api/invites/${token}/accept`, sam, { sharing: "summary", timeZone: "Asia/Singapore", ...accept });
  expect(res.status).toBe(200);
  return id;
}
const deliver = () => deliverNext(ctx, samId);
const status = async (id: string) => (await ctx.db.select().from(challenges).where(eq(challenges.id, id)))[0]!;
const onlyRoutine = () => {
  expect(ctx.hevyState.routines.size).toBe(1);
  return [...ctx.hevyState.routines.values()][0];
};

beforeEach(async () => {
  ctx = await setup();
  alex = await login("alex");
  sam = await login("sam");
  samId = (await ctx.db.select().from(users).where(eq(users.username, "sam")))[0]!.id;
});

test("accepting queues a delivery, which loads the routine and starts the clock", async () => {
  const id = await send("Dare", 90);
  expect(ctx.deliveries).toEqual([samId]);
  await deliver();

  const row = await status(id);
  expect(row).toMatchObject({ status: "active" });
  expect(row.dueAt!.getTime() - row.activatedAt!.getTime()).toBe(90 * 60_000);
  const routine = onlyRoutine();
  expect(routine.title).toBe(`🎯 alex: Dare · due ${formatDue(row.dueAt!, "Asia/Singapore")}`);
  expect(routine.notes).toContain("Go!\n\nBench Press: 2 × 10 @ 80 kg");
  expect(routine.folder_id).toBe(1);
  expect(routine.exercises[0]).toMatchObject({ exercise_template_id: "BENCH", sets: [{ weight_kg: 80, reps: 10 }, {}] });
  expect(await ctx.db.select().from(slotLoads)).toMatchObject([{ challengeId: id, unloadedAt: null }]);
});

test("one challenge is active at a time; declining loads the next into the same routine", async () => {
  const first = await send("First", 60);
  await deliver();
  const slow = await send("Slow", 500);
  const quick = await send("Quick", 100);
  await deliver();
  expect(onlyRoutine().title).toContain("First");
  const view = async () => (await get("/api/challenges", sam)).received.map((c: any) => [c.title, c.status, c.place]);
  expect(await view()).toEqual([["First", "active", null], ["Quick", "queued", 2], ["Slow", "queued", 3]]);
  expect((await get("/api/challenges", alex)).sent.find((c: any) => c.id === slow)).toMatchObject({ place: 3 });

  expect((await post(`/api/challenges/${slow}/next`, sam)).status).toBe(204);
  expect((await post(`/api/challenges/${first}/decline`, sam)).status).toBe(204);
  await deliver();
  expect(onlyRoutine().title).toContain("Slow");
  expect((await status(quick)).status).toBe("queued");
  const loads = await ctx.db.select().from(slotLoads).orderBy(slotLoads.loadedAt);
  expect(loads).toMatchObject([
    { challengeId: first, unloadedAt: expect.any(Date) },
    { challengeId: slow, unloadedAt: null },
  ]);
});

test("another person's active challenge doesn't change your place in the queue", async () => {
  await send("Sam 1");
  await deliver();
  await send("Sam 2");
  const samCookie = sam;
  sam = await login("kim");
  await send("Kim 1");
  const [kim] = await ctx.db.select().from(users).where(eq(users.username, "kim"));
  await deliverNext(ctx, kim!.id);
  expect((await get("/api/challenges", samCookie)).received).toMatchObject([{ place: null }, { title: "Sam 2", place: 2 }]);
});

test("the routine is marked idle when nothing is waiting", async () => {
  const id = await send("Dare");
  await deliver();
  await post(`/api/challenges/${id}/decline`, sam);
  await deliver();
  expect(onlyRoutine()).toMatchObject({ title: "🎯 No active challenge", exercises: [{}] });
  expect(await sweep(ctx.db)).toEqual([]);
});

test("with no free routine the challenge waits, its clock stopped, until one is freed", async () => {
  for (const n of [1, 2, 3, 4]) ctx.hevyState.routines.set(`own-${n}`, { title: `Mine ${n}` });
  expect(await get("/api/delivery", sam)).toEqual({ forecast: "full" });
  const id = await send("Dare");
  await deliver();
  expect(await status(id)).toMatchObject({ status: "queued", dueAt: null });
  expect((await get("/api/challenges", sam)).deliveryError).toBe("full");
  expect((await get("/api/challenges", alex)).sent[0]).toMatchObject({ status: "queued", needsSlot: true });
  expect([...ctx.hevyState.routines.values()].map((r) => r.title)).toEqual(["Mine 1", "Mine 2", "Mine 3", "Mine 4"]);
  expect(ctx.hevyState.folders).toEqual([]);
  expect(await sweep(ctx.db)).toEqual([]);

  ctx.hevyState.routines.delete("own-2");
  await post("/api/delivery/retry", sam);
  await deliver();
  expect((await status(id)).status).toBe("active");
  expect((await get("/api/challenges", alex)).sent[0]).toMatchObject({ status: "active", needsSlot: false });
  expect(ctx.hevyState.routines.size).toBe(4);
});

test("a waiting challenge can still be declined", async () => {
  for (const n of [1, 2, 3, 4]) ctx.hevyState.routines.set(`own-${n}`, {});
  const id = await send("Dare");
  await deliver();
  expect((await post(`/api/challenges/${id}/decline`, sam)).status).toBe(204);
  await deliver();
  expect((await get("/api/challenges", sam)).deliveryError).toBeNull();
});

test("a routine deleted in Hevy is created again", async () => {
  const id = await send("One");
  await deliver();
  ctx.hevyState.routines.clear();
  await post(`/api/challenges/${id}/decline`, sam);
  await send("Two");
  await deliver();
  expect(onlyRoutine().title).toContain("Two");
  expect(ctx.hevyState.folders).toHaveLength(1);
});

test("a Hevy outage leaves the challenge waiting and can be retried", async () => {
  const id = await send("Dare");
  ctx.hevyState.routineStatus = 503;
  await expect(deliver()).rejects.toThrow("503");
  expect((await status(id)).status).toBe("queued");
  expect((await get("/api/challenges", sam)).deliveryError).toBe("hevy");
  expect(await sweep(ctx.db)).toEqual([]);

  ctx.hevyState.routineStatus = 200;
  expect((await post("/api/delivery/retry", sam)).status).toBe(204);
  await deliver();
  expect((await status(id)).status).toBe("active");
  expect((await get("/api/challenges", sam)).deliveryError).toBeNull();
});

test("lost access asks for a reconnect without retrying, and logging in clears it", async () => {
  await send("Dare");
  ctx.hevyState.routineStatus = 401;
  await deliver();
  expect((await get("/api/challenges", sam)).deliveryError).toBe("reconnect");
  await login("sam");
  expect(await sweep(ctx.db)).toEqual([samId]);
});

test("the sweep marks overdue challenges as missed and moves the queue on", async () => {
  const first = await send("First");
  await deliver();
  const second = await send("Second");
  expect(await sweep(ctx.db)).toEqual([]);
  await ctx.db.update(challenges).set({ dueAt: new Date(Date.now() - 1000) }).where(eq(challenges.id, first));
  expect(await sweep(ctx.db)).toEqual([samId]);
  await deliver();
  expect((await status(first)).status).toBe("missed");
  expect((await status(second)).status).toBe("active");
});

test("only the recipient can decline or reorder, and only while it's open", async () => {
  const id = await send("Dare");
  expect((await post(`/api/challenges/${id}/decline`, alex)).status).toBe(409);
  expect((await post(`/api/challenges/${id}/next`, alex)).status).toBe(409);
  expect((await post(`/api/challenges/${id}/decline`, sam)).status).toBe(204);
  expect((await post(`/api/challenges/${id}/decline`, sam)).status).toBe(409);
});

test("after stop sharing the sender no longer sees progress", async () => {
  await send("Dare");
  await deliver();
  const [pair] = (await get("/api/sharing", sam)).sharing;
  await post(`/api/sharing/${pair.pairId}`, sam, { sharing: "none" });
  expect((await get("/api/challenges", alex)).sent[0]).toMatchObject({ status: "hidden", dueAt: null, place: null });
});

test("due times use the recipient's time zone", () => {
  const due = new Date("2026-12-28T20:05:00Z");
  expect(formatDue(due, "Asia/Singapore")).toBe("Tue 29 Dec 04:05");
  expect(formatDue(due, null)).toBe("Mon 28 Dec 20:05 UTC");
});
