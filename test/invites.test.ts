import { beforeEach, expect, test } from "vitest";
import { formatTimeLimit } from "../src/challenges/format.ts";
import { invites, pairs } from "../src/db/schema.ts";
import { setup } from "./helpers.ts";

let ctx: Awaited<ReturnType<typeof setup>>;
let alex: string, sam: string, kim: string;
let token: string;

async function login(username: string, next = "") {
  ctx.hevyState.username = username;
  const start = await ctx.app.request(`/auth/hevy/start${next && `?next=${encodeURIComponent(next)}`}`);
  const state = new URL(start.headers.get("location")!).searchParams.get("state");
  const res = await ctx.app.request(`/auth/hevy/callback?code=x&state=${state}`, {
    headers: { cookie: start.headers.getSetCookie()[0]!.split(";")[0]! },
  });
  const cookie = res.headers.getSetCookie().find((c) => c.startsWith("session="))!.split(";")[0]!;
  return { cookie, location: res.headers.get("location") };
}

const get = async (path: string, cookie = "") => (await ctx.app.request(path, { headers: { cookie } })).json();
const post = (path: string, cookie: string, body: unknown = {}) =>
  ctx.app.request(path, { method: "POST", headers: { cookie }, body: JSON.stringify(body) });
const accept = (cookie: string, sharing = "summary") => post(`/api/invites/${token}/accept`, cookie, { sharing });
const newChallenge = async () => {
  const exercises = [{ templateId: "BENCH", sets: 3, reps: 10 }];
  await post("/api/challenges", alex, { title: "Dare", dueInMinutes: 90, exercises });
  return (await get("/api/challenges", alex)).sent[0].invite.token as string;
};

beforeEach(async () => {
  ctx = await setup();
  alex = (await login("alex")).cookie;
  sam = (await login("sam")).cookie;
  kim = (await login("kim")).cookie;
  token = await newChallenge();
});

test("an open invite can be read without logging in", async () => {
  expect(await get(`/api/invites/${token}`)).toMatchObject({ state: "open", sender: "alex", challenge: { title: "Dare", dueInMinutes: 90 } });
  expect(await get(`/api/invites/${token}`, alex)).toMatchObject({ state: "own" });
  expect((await ctx.app.request("/api/invites/nope")).status).toBe(404);
});

test("accepting records consent and shows up for both people", async () => {
  expect((await accept(sam)).status).toBe(200);
  expect((await get("/api/challenges", sam)).received).toMatchObject([{ title: "Dare", sender: "alex", status: "queued" }]);
  expect((await get("/api/challenges", alex)).sent).toMatchObject([{ recipient: "sam", status: "queued" }]);
  expect(await ctx.db.select().from(pairs)).toMatchObject([
    { shareLevel: "summary", sharingEnabled: true, consentedAt: expect.any(Date) },
  ]);
});

test("only the first person can accept, and others no longer see it", async () => {
  const statuses = await Promise.all([accept(sam), accept(kim)]);
  expect(statuses.map((r) => r.status).sort()).toEqual([200, 409]);
  expect(await ctx.db.select().from(pairs)).toHaveLength(1);
  expect(await get(`/api/invites/${token}`)).toEqual({ state: "taken" });
});

test("accepting twice is harmless", async () => {
  await accept(sam);
  expect((await accept(sam)).status).toBe(200);
  expect(await get(`/api/invites/${token}`, sam)).toMatchObject({ state: "accepted" });
});

test("your own, expired and signed-out accepts are refused", async () => {
  expect((await accept(alex)).status).toBe(409);
  expect((await accept("")).status).toBe(401);
  expect((await accept(sam, "everything")).status).toBe(400);
  await ctx.db.update(invites).set({ expiresAt: new Date(0) });
  expect((await accept(sam)).status).toBe(409);
  expect(await get(`/api/invites/${token}`)).toEqual({ state: "expired" });
});

test("only the sender can make a new link, it replaces the old one, and not after accepting", async () => {
  const { id } = (await get("/api/challenges", alex)).sent[0];
  expect((await post(`/api/challenges/${id}/invite`, sam)).status).toBe(404);
  const old = token;
  token = (await (await post(`/api/challenges/${id}/invite`, alex)).json()).token;
  expect((await ctx.app.request(`/api/invites/${old}`)).status).toBe(404);
  await accept(sam);
  expect((await post(`/api/challenges/${id}/invite`, alex)).status).toBe(404);
});

test("only the recipient can change what they share", async () => {
  await accept(sam, "detailed");
  const [pair] = (await get("/api/sharing", sam)).sharing;
  expect(pair).toMatchObject({ sender: "alex", sharing: "detailed" });
  expect((await post(`/api/sharing/${pair.pairId}`, alex, { sharing: "detailed" })).status).toBe(404);
  expect((await post(`/api/sharing/${pair.pairId}`, sam, { sharing: "none" })).status).toBe(200);
  expect((await get("/api/sharing", sam)).sharing).toMatchObject([{ sharing: "none" }]);
  expect((await get("/api/sharing", alex)).sharing).toEqual([]);
});

test("login returns to the invite, but never to another site", async () => {
  expect((await login("sam", `/i/${token}`)).location).toBe(`/i/${token}`);
  for (const bad of ["https://evil.example", "//evil.example", "/i/../x", "/i/x~y"]) {
    expect((await login("sam", bad)).location).toBe("/");
  }
});

test("time limits read naturally", () => {
  expect([90, 1440, 3 * 1440 + 61, 45].map(formatTimeLimit)).toEqual(["1 h 30 min", "1 day", "3 days 1 h 1 min", "45 min"]);
});
