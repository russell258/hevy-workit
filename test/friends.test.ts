import { eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { invites, users } from "../src/db/schema.ts";
import { setup } from "./helpers.ts";

let ctx: Awaited<ReturnType<typeof setup>>;
let alex: string, sam: string, kim: string;
let id: Record<string, string>;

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
const create = (from: string, toUserId?: string) =>
  post("/api/challenges", from, { toUserId, title: "Dare", dueInMinutes: 600, exercises: [{ templateId: "BENCH", sets: 1, reps: 10 }] });
const names = async (who: string) => (await get("/api/friends", who)).friends.map((f: { username: string }) => f.username);
const accept = (who: string, token: string) => post(`/api/invites/${token}/accept`, who, { sharing: "summary" });
const inbox = async (who: string) => (await get("/api/notifications", who)).items.map((n: { title: string }) => n.title);

beforeEach(async () => {
  ctx = await setup();
  [alex, sam, kim] = [await login("alex"), await login("sam"), await login("kim")];
  id = Object.fromEntries((await ctx.db.select().from(users)).map((u) => [u.username, u.id]));
  await create(alex);
  await accept(sam, (await get("/api/challenges", alex)).sent[0].invite.token);
});

test("people become friends in both directions after a first accepted challenge", async () => {
  expect([await names(alex), await names(sam), await names(kim)]).toEqual([["sam"], ["alex"], []]);
});

test("a direct challenge arrives as a request with a notification, and needs accepting", async () => {
  ctx.deliveries.length = 0;
  expect((await create(sam, id.alex)).status).toBe(201);
  expect(ctx.deliveries).toEqual([id.alex]);
  const { requests, received } = await get("/api/challenges", alex);
  expect(requests).toMatchObject([{ title: "Dare", sender: "sam" }]);
  expect(received).toEqual([]);
  expect(await inbox(alex)).toContain("sam challenged you");
  expect((await get("/api/challenges", sam)).sent[0]).toMatchObject({ status: "pending", sentTo: "alex" });

  expect(await get(`/api/invites/${requests[0].token}`, kim)).toEqual({ state: "taken" });
  expect((await accept(kim, requests[0].token)).status).toBe(409);
  expect((await accept(alex, requests[0].token)).status).toBe(200);
  const after = await get("/api/challenges", alex);
  expect([after.requests, after.received.length]).toEqual([[], 1]);
});

test("a request can be declined by its recipient only, for good", async () => {
  await create(sam, id.alex);
  const { token } = (await get("/api/challenges", alex)).requests[0];
  expect((await post(`/api/invites/${token}/decline`, kim)).status).toBe(409);
  expect((await post(`/api/invites/${token}/decline`, alex)).status).toBe(204);
  expect((await accept(alex, token)).status).toBe(409);
  expect((await get("/api/challenges", alex)).requests).toEqual([]);
  expect((await get("/api/challenges", sam)).sent[0]).toMatchObject({ status: "declined", sentTo: "alex" });
  expect(await inbox(sam)).toContain('alex declined "Dare"');
});

test("strangers, yourself, and people who stopped sharing can't be sent to directly", async () => {
  expect((await create(alex, id.kim)).status).toBe(400);
  expect((await create(alex, id.alex)).status).toBe(400);
  const [pair] = (await get("/api/sharing", sam)).sharing;
  await post(`/api/sharing/${pair.pairId}`, sam, { sharing: "none" });
  expect(await names(alex)).toEqual([]);
  expect((await create(alex, id.sam)).status).toBe(400);
  expect(await names(sam)).toEqual(["alex"]);
});

test("one friend can only have a few unanswered challenges from you", async () => {
  for (let i = 0; i < 5; i++) expect((await create(alex, id.sam)).status).toBe(201);
  expect((await create(alex, id.sam)).status).toBe(400);
  await ctx.db.update(invites).set({ expiresAt: new Date(0) }).where(eq(invites.forUserId, id.sam!));
  expect((await get("/api/challenges", sam)).requests).toEqual([]);
  expect((await create(alex, id.sam)).status).toBe(201);
});

test("the sender can delete a challenge nobody has accepted, and its link and notification go too", async () => {
  await create(alex, id.sam);
  const { token, id: challengeId } = (await get("/api/challenges", sam)).requests[0];
  expect((await post(`/api/challenges/${challengeId}/delete`, sam)).status).toBe(409);
  expect((await post(`/api/challenges/${challengeId}/delete`, alex)).status).toBe(204);
  expect((await get("/api/challenges", sam)).requests).toEqual([]);
  expect(await inbox(sam)).not.toContain("alex challenged you");
  expect((await accept(sam, token)).status).toBe(404);
  expect((await get("/api/challenges", alex)).sent).toHaveLength(1);
});

test("an accepted or declined challenge can't be deleted", async () => {
  const [accepted] = (await get("/api/challenges", alex)).sent;
  expect((await post(`/api/challenges/${accepted.id}/delete`, alex)).status).toBe(409);
  await create(alex, id.sam);
  const { token, id: declined } = (await get("/api/challenges", sam)).requests[0];
  await post(`/api/invites/${token}/decline`, sam);
  expect((await post(`/api/challenges/${declined}/delete`, alex)).status).toBe(409);
  expect((await get("/api/challenges", alex)).sent).toHaveLength(2);
});
