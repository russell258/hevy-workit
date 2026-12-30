import { eq, sql } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { dailyUpkeep } from "../src/account/upkeep.ts";
import { challenges, users, webhookEvents } from "../src/db/schema.ts";
import { deliverNext, sweep } from "../src/delivery/deliver.ts";
import { completeSlotChallenge } from "../src/matching/slot.ts";
import { setup } from "./helpers.ts";

const DAY = 24 * 60 * 60 * 1000;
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
async function send(title: string): Promise<string> {
  const exercises = [{ templateId: "BENCH", sets: 1, reps: 10 }];
  const { id } = await (await post("/api/challenges", alex, { title, message: "Hi", dueInMinutes: 600, exercises })).json();
  const { token } = (await get("/api/challenges", alex)).sent.find((c: { id: string }) => c.id === id).invite;
  await post(`/api/invites/${token}/accept`, sam, { sharing: "detailed" });
  return id;
}
const finish = () => {
  const at = new Date(Date.now() + 5).toISOString();
  const set = { type: "normal", weight_kg: null, reps: 10, distance_meters: null, duration_seconds: null };
  return completeSlotChallenge(ctx.db, samId, {
    id: "secret-workout", title: "W", routine_id: "routine-1", start_time: at, end_time: at,
    exercises: [{ exercise_template_id: "BENCH", title: "", sets: [set] }],
  });
};
const erase = (who: string) => post("/api/account/delete", who);
const routine = () => [...ctx.hevyState.routines.values()][0];

/** Everything in every table of ours, as one string. */
async function wholeDatabase(): Promise<string> {
  const { rows } = await ctx.db.execute<{ t: string }>(sql`select tablename as t from pg_tables where schemaname = 'public'`);
  const parts = await Promise.all(rows.map(async ({ t }) => (await ctx.db.execute(sql.raw(`select * from "${t}"`))).rows));
  return JSON.stringify(parts);
}

beforeEach(async () => {
  ctx = await setup();
  alex = await login("alex");
  sam = await login("sam");
  samId = (await ctx.db.select().from(users).where(eq(users.username, "sam")))[0]!.id;
});

test("deleting a recipient leaves no trace of them, even for the sender", async () => {
  await send("Done one");
  await deliverNext(ctx, samId);
  await finish();
  await send("Waiting one");
  await ctx.db.insert(webhookEvents).values({ workoutId: "secret-workout", userId: samId });
  await deliverNext(ctx, samId);
  expect(await wholeDatabase()).toContain("secret-workout");

  const res = await erase(sam);
  expect(await res.json()).toEqual({ routineEmptied: true });
  const left = await wholeDatabase();
  for (const trace of [samId, "sam", "secret-workout", '"outcome"', "routine-1"]) expect(left).not.toContain(trace);
  expect((await get("/api/challenges", alex)).sent).toMatchObject([
    { status: "cancelled", recipient: null, result: null },
    { status: "cancelled", recipient: null, result: null },
  ]);
  expect(routine()).toMatchObject({ title: "You can delete this routine" });
  expect((await ctx.app.request("/api/me", { headers: { cookie: sam } })).status).toBe(401);
});

test("deleting a sender clears their challenge from the friend's Hevy and moves the queue on", async () => {
  await send("Alex's dare");
  await deliverNext(ctx, samId);
  ctx.deliveries.length = 0;
  await erase(alex);
  expect(ctx.deliveries).toEqual([samId]);
  expect(await sweep(ctx.db)).toEqual([samId]);
  await deliverNext(ctx, samId);
  expect(JSON.stringify(routine())).not.toMatch(/alex|dare|BENCH/i);
  expect(await sweep(ctx.db)).toEqual([]);
  expect((await get("/api/challenges", sam)).received).toEqual([]);
  expect(await wholeDatabase()).not.toMatch(/alex/i);
});

test("deletion goes ahead when Hevy is down or access is lost", async () => {
  await send("Dare");
  await deliverNext(ctx, samId);
  ctx.hevyState.routineStatus = 503;
  expect(await (await erase(sam)).json()).toEqual({ routineEmptied: false });
  expect(await wholeDatabase()).not.toContain(samId);
});

test("someone who disconnected in Hevy is deleted at the second refused daily check, unless they come back", async () => {
  const check = () => dailyUpkeep(ctx);
  const since = async () => (await ctx.db.select().from(users).where(eq(users.id, samId)))[0]?.disconnectedAt;
  const working = ctx.hevy.getUserInfo;
  const { HevyApiError } = await import("../src/hevy/client.ts");
  let failure = 503;
  ctx.hevy.getUserInfo = async () => { throw new HevyApiError(failure, "/v1/user/info"); };
  await check();
  expect(await since()).toBeNull();
  failure = 401;
  await check();
  const first = await since();
  expect(first).toBeInstanceOf(Date);
  await check();
  expect(await since()).toEqual(first);

  await login("sam").catch(() => {});
  ctx.hevy.getUserInfo = working;
  await login("sam");
  expect(await since()).toBeNull();

  ctx.hevy.getUserInfo = async () => { throw new HevyApiError(failure, "/v1/user/info"); };
  await ctx.db.update(users).set({ disconnectedAt: new Date(Date.now() - DAY) }).where(eq(users.id, samId));
  failure = 503; // Hevy being down says nothing about whether they disconnected.
  await check();
  expect(await since()).toBeInstanceOf(Date);
  failure = 401;
  await check();
  expect(await since()).toBeUndefined();
  expect(await ctx.db.select().from(users)).toHaveLength(1);
});

test("workout ids are kept for 30 days", async () => {
  const at = (days: number) => new Date(Date.now() - days * DAY);
  await ctx.db.insert(webhookEvents).values([
    { workoutId: "old", userId: samId, receivedAt: at(31) },
    { workoutId: "new", userId: samId, receivedAt: at(29) },
  ]);
  await dailyUpkeep(ctx);
  expect((await ctx.db.select().from(webhookEvents)).map((e) => e.workoutId)).toEqual(["new"]);
  expect(await ctx.db.select().from(challenges)).toEqual([]);
});
