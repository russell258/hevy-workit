import { createECDH, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, expect, test, vi } from "vitest";
import { challenges, notifications, pushSubscriptions, users } from "../src/db/schema.ts";
import { deliverNext, sweep } from "../src/delivery/deliver.ts";
import { completeSlotChallenge } from "../src/matching/slot.ts";
import { isPushEndpoint, loadPushKeys, pushPending, type SendPush } from "../src/notify/push.ts";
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
const titles = async (who: string) =>
  (await get("/api/notifications", who)).items.map((n: { title: string }) => n.title).reverse();

async function send(title: string, dueInMinutes = 600): Promise<string> {
  const exercises = [{ templateId: "BENCH", sets: 1, reps: 10 }, { templateId: "RUN", sets: 1, distanceMeters: 1000 }];
  const { id } = await (await post("/api/challenges", alex, { title, dueInMinutes, exercises })).json();
  const { token } = (await get("/api/challenges", alex)).sent.find((c: { id: string }) => c.id === id).invite;
  await post(`/api/invites/${token}/accept`, sam, { sharing: "summary", timeZone: "UTC" });
  return id;
}
const deliver = () => deliverNext(ctx, samId);
const finish = () => {
  const start = new Date(Date.now() + 5).toISOString();
  const set = { type: "normal", weight_kg: null, reps: 10, distance_meters: null, duration_seconds: null };
  return completeSlotChallenge(ctx.db, samId, {
    id: "w", title: "W", routine_id: "routine-1", start_time: start, end_time: start,
    exercises: [{ exercise_template_id: "BENCH", title: "", sets: [set] }],
  });
};
const p256dh = (() => {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  return ecdh.getPublicKey("base64url");
})();
const device = (n: number) => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/${n}`,
  keys: { p256dh, auth: randomBytes(16).toString("base64url") },
});

beforeEach(async () => {
  ctx = await setup();
  alex = await login("alex");
  sam = await login("sam");
  samId = (await ctx.db.select().from(users).where(eq(users.username, "sam")))[0]!.id;
});

test("both people hear about a challenge from accept to finish, once each", async () => {
  await send("Dare");
  await deliver();
  await deliver();
  await finish();
  expect(await titles(sam)).toEqual(["alex's challenge is in Hevy", '"Dare" is done']);
  expect(await titles(alex)).toEqual(['sam accepted "Dare"', 'sam finished "Dare"']);
  expect((await get("/api/notifications", alex)).items[0].body).toBe("1 of 2 targets hit.");
});

test("a queued challenge says so; declined and missed are reported", async () => {
  const first = await send("First");
  await deliver();
  const second = await send("Second");
  expect((await get("/api/notifications", alex)).items[0].body).toContain("queue");
  await post(`/api/challenges/${second}/decline`, sam);
  await ctx.db.update(challenges).set({ dueAt: new Date(0) }).where(eq(challenges.id, first));
  await sweep(ctx.db);
  expect(await titles(alex)).toEqual(['sam accepted "First"', 'sam accepted "Second"', 'sam declined "Second"', 'sam missed "First"']);
  expect(await titles(sam)).toContain(`Time's up on "First"`);
});

test("a full account is told once, not on every check", async () => {
  for (const n of [1, 2, 3, 4]) ctx.hevyState.routines.set(`own-${n}`, {});
  await send("Dare");
  await deliver();
  await deliver();
  expect(await titles(sam)).toEqual(["Free up a routine to start"]);
  expect(await titles(alex)).toEqual(['sam accepted "Dare"', "sam needs a free routine"]);
});

test("after stop sharing the sender hears nothing more", async () => {
  await send("Dare");
  await deliver();
  const [pair] = (await get("/api/sharing", sam)).sharing;
  await post(`/api/sharing/${pair.pairId}`, sam, { sharing: "none" });
  await finish();
  expect(await titles(alex)).toEqual(['sam accepted "Dare"']);
  expect((await get("/api/notifications", sam)).items[0].body).toBe("1 of 2 targets hit.");
});

test("reminders come a day ahead, sooner for short challenges, never under an hour, and once", async () => {
  const cases: [limit: number, left: number, reminded: boolean][] = [
    [7 * 1440, 25 * 60, false], [7 * 1440, 23 * 60, true], [120, 40, false], [120, 29, true], [45, 5, false],
  ];
  const id = await send("Dare");
  await deliver();
  for (const [dueInMinutes, left, reminded] of cases) {
    await ctx.db.delete(notifications);
    await ctx.db.update(challenges).set({ dueInMinutes, dueAt: new Date(Date.now() + left * 60_000) }).where(eq(challenges.id, id));
    await sweep(ctx.db);
    await sweep(ctx.db);
    expect([dueInMinutes, left, await titles(sam)]).toEqual([dueInMinutes, left, reminded ? ['"Dare" is due soon'] : []]);
  }
});

test("reading marks only your own notifications", async () => {
  await send("Dare");
  const [{ id }] = (await get("/api/notifications", alex)).items;
  await post("/api/notifications/read", sam, { ids: [id] });
  expect((await get("/api/notifications", alex)).items[0].readAt).toBeNull();
  await post("/api/notifications/read", alex, { ids: [id] });
  expect((await get("/api/notifications", alex)).items[0].readAt).not.toBeNull();
});

test("pushes go once to each of the person's devices, and dead devices are dropped", async () => {
  await post("/api/push/subscribe", alex, device(1));
  await post("/api/push/subscribe", alex, device(2));
  await post("/api/push/subscribe", sam, device(3));
  await send("Dare");
  const sent = vi.fn<SendPush>(async (d) => (d.endpoint.endsWith("2") ? 410 : 201));
  const push = () => pushPending(ctx.db, { publicKey: "", privateKey: "" }, "https://x", sent);
  await push();
  await push();
  expect(sent.mock.calls.map(([d]) => d.endpoint.at(-1)).sort()).toEqual(["1", "2"]);
  expect(JSON.parse(sent.mock.calls[0]![1])).toMatchObject({ title: 'sam accepted "Dare"' });
  expect(await ctx.db.select().from(pushSubscriptions)).toHaveLength(2);
});

test("a device follows the latest login and only its owner can remove it", async () => {
  expect((await post("/api/push/subscribe", alex, device(1))).status).toBe(204);
  await post("/api/push/subscribe", sam, device(1));
  await post("/api/push/unsubscribe", alex, { endpoint: device(1).endpoint });
  expect(await ctx.db.select().from(pushSubscriptions)).toMatchObject([{ userId: samId }]);
  await post("/api/push/unsubscribe", sam, { endpoint: device(1).endpoint });
  expect(await ctx.db.select().from(pushSubscriptions)).toHaveLength(0);
});

test("only real push services and valid keys are accepted", async () => {
  for (const good of ["https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/x", "https://wns2-sg2p.notify.windows.com/x"]) {
    expect([good, isPushEndpoint(good)]).toEqual([good, true]);
  }
  for (const bad of ["http://fcm.googleapis.com/x", "https://localhost/x", "https://fcm.googleapis.com.evil.com/x", "https://fcm.googleapis.com:8443/x", "https://a@fcm.googleapis.com/", "x"]) {
    expect([bad, isPushEndpoint(bad)]).toEqual([bad, false]);
  }
  const { endpoint, keys } = device(1);
  expect((await post("/api/push/subscribe", sam, { endpoint, keys: { ...keys, auth: "abc" } })).status).toBe(400);
  expect((await post("/api/push/subscribe", "", device(1))).status).toBe(401);
});

test("push keys are made once and stored encrypted", async () => {
  const first = await loadPushKeys(ctx.db, ctx.cipher);
  expect(await loadPushKeys(ctx.db, ctx.cipher)).toEqual(first);
  expect(first.publicKey.length).toBeGreaterThan(80);
});
