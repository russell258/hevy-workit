import { createHmac } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { challenges, slotLoads, users, webhookEvents } from "../src/db/schema.ts";
import { deliverNext, sweep } from "../src/delivery/deliver.ts";
import { processWorkoutEvent } from "../src/hevy/processWorkoutEvent.ts";
import { setup } from "./helpers.ts";

let ctx: Awaited<ReturnType<typeof setup>>;
let alex: string, sam: string, samId: string;
let workouts = 0;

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

async function send(title: string, sharing = "summary"): Promise<string> {
  const exercises = [
    { templateId: "BENCH", sets: 2, reps: 10, weightKg: 80 },
    { templateId: "RUN", sets: 1, distanceMeters: 5000 },
  ];
  const { id } = await (await post("/api/challenges", alex, { title, dueInMinutes: 60, exercises })).json();
  const { token } = (await get("/api/challenges", alex)).sent.find((c: { id: string }) => c.id === id).invite;
  await post(`/api/invites/${token}/accept`, sam, { sharing });
  return id;
}

const bench = (n: number) => ({
  exercise_template_id: "BENCH",
  sets: Array.from({ length: n }, () => ({ type: "normal", weight_kg: 80, reps: 10, distance_meters: null, duration_seconds: null })),
});
const run = { exercise_template_id: "RUN", sets: [{ type: "normal", weight_kg: null, reps: null, distance_meters: 5000, duration_seconds: 1500 }] };

/** The whole path: a signed webhook, then the worker. */
async function finishWorkout(over: Record<string, unknown> = {}) {
  const id = `w${++workouts}`;
  const start = new Date(Date.now() + 5);
  ctx.hevyState.workout = {
    id, title: "W", routine_id: "routine-1", start_time: start.toISOString(),
    end_time: new Date(start.getTime() + 60_000).toISOString(), exercises: [bench(2), run], ...over,
  };
  const body = JSON.stringify({ type: "workout.created", workoutId: id, userId: "hevy-sam" });
  const signature = `sha256=${createHmac("sha256", "shh").update(body).digest("hex")}`;
  const res = await ctx.app.request("/webhooks/hevy", { method: "POST", body, headers: { "Hevy-Signature": signature } });
  expect(res.status).toBe(200);
  const [event] = await ctx.db.select().from(webhookEvents).where(eq(webhookEvents.workoutId, id));
  await processWorkoutEvent(ctx, event!.id);
}
const deliver = () => deliverNext(ctx, samId);
const row = async (id: string) => (await ctx.db.select().from(challenges).where(eq(challenges.id, id)))[0]!;

beforeEach(async () => {
  ctx = await setup();
  alex = await login("alex");
  sam = await login("sam");
  samId = (await ctx.db.select().from(users).where(eq(users.username, "sam")))[0]!.id;
});

test("finishing the routine completes the challenge and loads the next one", async () => {
  const first = await send("First");
  await deliver();
  const second = await send("Second");
  ctx.deliveries.length = 0;
  await finishWorkout();
  expect(await row(first)).toMatchObject({ status: "completed", completedAt: expect.any(Date) });
  expect(ctx.deliveries).toEqual([samId]);
  await deliver();
  expect((await row(second)).status).toBe("active");
  expect([...ctx.hevyState.routines.values()][0].title).toContain("Second");
});

test("with nothing waiting the routine says done", async () => {
  await send("Dare");
  await deliver();
  await finishWorkout();
  await deliver();
  expect([...ctx.hevyState.routines.values()][0].title).toBe("✅ Done · Dare");
});

test("an unfinished workout is partly hit", async () => {
  const id = await send("Dare");
  await deliver();
  await finishWorkout({ exercises: [bench(1)] });
  expect(await row(id)).toMatchObject({
    status: "partial",
    result: { exercises: [{ templateId: "BENCH", outcome: "partly" }, { templateId: "RUN", outcome: "missed" }] },
  });
});

test("the sender sees real numbers only if they're shared", async () => {
  await send("Dare", "summary");
  await deliver();
  await finishWorkout();
  const seen = async (who: string, list: string) => (await get("/api/challenges", who))[list][0];
  expect((await seen(alex, "sent")).result).toEqual({
    exercises: [{ templateId: "BENCH", outcome: "hit" }, { templateId: "RUN", outcome: "hit" }],
  });
  expect((await seen(sam, "received")).result.exercises[0].sets).toHaveLength(2);

  const [pair] = (await get("/api/sharing", sam)).sharing;
  await post(`/api/sharing/${pair.pairId}`, sam, { sharing: "detailed" });
  expect((await seen(alex, "sent")).result.exercises[0].sets[0]).toEqual({ reps: 10, weightKg: 80 });
  await post(`/api/sharing/${pair.pairId}`, sam, { sharing: "none" });
  expect(await seen(alex, "sent")).toMatchObject({ status: "hidden", result: null, completedAt: null });
});

test("other workouts don't count", async () => {
  const id = await send("Dare");
  await deliver();
  await finishWorkout({ routine_id: null });
  await finishWorkout({ routine_id: "someone-elses" });
  await finishWorkout({ exercises: [{ ...run, exercise_template_id: "OTHER" }] });
  await finishWorkout({ start_time: new Date(Date.now() - 3_600_000).toISOString() });
  await finishWorkout({ start_time: new Date(Date.now() + 2 * 3_600_000).toISOString() });
  expect((await row(id)).status).toBe("active");
});

test("a workout started in time still counts after the deadline passed", async () => {
  const id = await send("Dare");
  await deliver();
  const next = await send("Next");
  const hour = 3_600_000;
  await ctx.db.update(slotLoads).set({ loadedAt: new Date(Date.now() - 2 * hour) });
  await ctx.db.update(challenges).set({ dueAt: new Date(Date.now() - 1000) }).where(eq(challenges.id, id));
  await sweep(ctx.db);
  await deliver();
  expect((await row(id)).status).toBe("missed");
  await finishWorkout({ start_time: new Date(Date.now() - hour).toISOString() });
  expect((await row(id)).status).toBe("completed");
  expect((await row(next)).status).toBe("active");
});

test("a second workout doesn't change a finished or declined challenge", async () => {
  const id = await send("Dare");
  await deliver();
  await finishWorkout({ exercises: [bench(1)] });
  const before = await row(id);
  await finishWorkout();
  expect(await row(id)).toEqual(before);

  await deliver();
  const other = await send("Other");
  await deliver();
  await post(`/api/challenges/${other}/decline`, sam);
  await finishWorkout();
  expect((await row(other)).status).toBe("declined");
});
