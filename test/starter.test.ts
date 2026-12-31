import { eq, ne } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { eraseUser } from "../src/account/erase.ts";
import { dailyUpkeep } from "../src/account/upkeep.ts";
import { giveStarter, HOUSE_HEVY_ID } from "../src/challenges/starter.ts";
import type { Exercise } from "../src/challenges/metrics.ts";
import { challenges, notifications, pairs, users } from "../src/db/schema.ts";
import { deliverNext } from "../src/delivery/deliver.ts";
import { completeSlotChallenge } from "../src/matching/slot.ts";
import { setup } from "./helpers.ts";

const squat: Exercise = { id: "SQUAT", title: "Squat (Bodyweight)", type: "reps_only", muscle: "quads", equipment: "none", thumbnailUrl: null };
let ctx: Awaited<ReturnType<typeof setup>>;
let available: Exercise[];

beforeEach(async () => {
  ctx = await setup({ giveStarter: (db, id) => giveStarter(db, id, async () => available) });
  available = [squat];
});

async function login(username: string, next = "") {
  ctx.hevyState.username = username;
  const start = await ctx.app.request(`/auth/hevy/start${next && `?next=${next}`}`);
  const state = new URL(start.headers.get("location")!).searchParams.get("state");
  const res = await ctx.app.request(`/auth/hevy/callback?code=x&state=${state}`, {
    headers: { cookie: start.headers.getSetCookie()[0]!.split(";")[0]! },
  });
  expect(res.status).toBe(302);
  return res.headers.getSetCookie().find((c) => c.startsWith("session="))!.split(";")[0]!;
}
const get = async (path: string, cookie: string) => (await ctx.app.request(path, { headers: { cookie } })).json();
const post = (path: string, cookie: string, body: unknown = {}) =>
  ctx.app.request(path, { method: "POST", headers: { cookie }, body: JSON.stringify(body) });
const idOf = async (username: string) => (await ctx.db.select().from(users).where(eq(users.username, username)))[0]!.id;

test("a new user can do the whole loop alone, without gaining a friend", async () => {
  const sam = await login("sam");
  const samId = await idOf("sam");
  const [request] = (await get("/api/challenges", sam)).requests;
  expect(request).toMatchObject({ sender: "Workout Challenge", spec: { exercises: [{ templateId: "SQUAT", sets: 1, reps: 10 }] } });
  expect(await get(`/api/invites/${request.token}`, sam)).toMatchObject({ state: "open", starter: true });

  expect((await post(`/api/invites/${request.token}/accept`, sam, { sharing: "summary" })).status).toBe(200);
  await deliverNext(ctx, samId);
  const at = new Date(Date.now() + 5).toISOString();
  const set = { type: "normal", weight_kg: null, reps: 10, distance_meters: null, duration_seconds: null };
  await completeSlotChallenge(ctx.db, samId, {
    id: "w", title: "W", routine_id: "routine-1", start_time: at, end_time: at,
    exercises: [{ exercise_template_id: "SQUAT", title: "", sets: [set] }],
  });

  expect((await get("/api/challenges", sam)).received).toMatchObject([{ status: "completed", starter: true }]);
  expect(await ctx.db.select().from(pairs)).toEqual([]);
  expect((await get("/api/friends", sam)).friends).toEqual([]);
  expect((await get("/api/sharing", sam)).sharing).toEqual([]);
  const inbox = await ctx.db.select().from(notifications);
  expect(inbox.every((n) => n.userId === samId)).toBe(true);
  expect(inbox.find((n) => n.kind === "finished")!.body).toBe("1 of 1 targets hit.");
});

test("it is sent once, also after declining", async () => {
  const sam = await login("sam");
  await login("sam");
  const { requests } = await get("/api/challenges", sam);
  expect(requests).toHaveLength(1);
  await post(`/api/invites/${requests[0].token}/decline`, sam);
  await login("sam");
  expect((await get("/api/challenges", sam)).requests).toEqual([]);
  expect(await ctx.db.select().from(challenges)).toHaveLength(1);
});

test("someone who follows a friend's link doesn't get one", async () => {
  await login("sam", "/i/abc");
  expect(await ctx.db.select().from(challenges)).toEqual([]);
});

test("login works when no starter exercise is available", async () => {
  available = [];
  const sam = await login("sam");
  expect((await get("/api/challenges", sam)).requests).toEqual([]);
});

test("the daily check leaves our own sender alone, and deleting a user removes their starter", async () => {
  await login("sam");
  const samId = await idOf("sam");
  await login("alex");
  await dailyUpkeep(ctx);
  await ctx.db.update(users).set({ disconnectedAt: new Date(0) }).where(ne(users.hevyUserId, HOUSE_HEVY_ID));
  const { HevyApiError } = await import("../src/hevy/client.ts");
  ctx.hevy.getUserInfo = async () => { throw new HevyApiError(401, "/v1/user/info"); };
  await eraseUser(ctx, samId);
  expect(await ctx.db.select().from(challenges)).toHaveLength(1);
  await dailyUpkeep(ctx);
  expect(await ctx.db.select().from(challenges)).toEqual([]);
  expect(await ctx.db.select().from(users)).toMatchObject([{ hevyUserId: HOUSE_HEVY_ID, disconnectedAt: null }]);
});
