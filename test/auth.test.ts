import type { Hono } from "hono";
import { beforeEach, expect, test, vi } from "vitest";
import { ReconnectRequiredError } from "../src/auth/tokens.ts";
import { createTokenCipher } from "../src/crypto.ts";
import { oauthTokens, users } from "../src/db/schema.ts";
import { setup } from "./helpers.ts";

let ctx: Awaited<ReturnType<typeof setup>>;
beforeEach(async () => {
  ctx = await setup();
});

const cookieFrom = (res: Response, name: string) =>
  res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`))!.split(";")[0]!;

async function begin(app: Hono) {
  const res = await app.request("/auth/hevy/start");
  const url = new URL(res.headers.get("location")!);
  return { url, state: url.searchParams.get("state")!, cookie: cookieFrom(res, "oauth_state") };
}

async function login(app: Hono) {
  const { state, cookie } = await begin(app);
  return app.request(`/auth/hevy/callback?code=abc&state=${state}`, { headers: { cookie } });
}

test("login stores encrypted tokens and starts a session", async () => {
  const res = await login(ctx.app);
  expect(res.status).toBe(302);
  expect(ctx.hevyState.tokenRequests[0]).toMatchObject({ grant_type: "authorization_code", code: "abc" });

  const [row] = await ctx.db.select().from(oauthTokens);
  expect(row!.accessTokenEnc).not.toContain("access-1");
  expect(ctx.cipher.decrypt(row!.refreshTokenEnc)).toBe("refresh-1");

  const me = await ctx.app.request("/api/me", { headers: { cookie: cookieFrom(res, "session") } });
  expect(await me.json()).toMatchObject({ username: "sam", isPro: false, units: "kg" });
});

test("logging in again reuses the user and replaces the tokens", async () => {
  await login(ctx.app);
  await login(ctx.app);
  expect(await ctx.db.select().from(users)).toHaveLength(1);
  const rows = await ctx.db.select().from(oauthTokens);
  expect(rows).toHaveLength(1);
  expect(ctx.cipher.decrypt(rows[0]!.accessTokenEnc)).toBe("access-2");
});

test("callback rejects a wrong or missing state without calling Hevy", async () => {
  const { state, cookie } = await begin(ctx.app);
  const wrong = await ctx.app.request("/auth/hevy/callback?code=abc&state=nope", { headers: { cookie } });
  const missing = await ctx.app.request(`/auth/hevy/callback?code=abc&state=${state}`);
  expect([wrong.status, missing.status]).toEqual([400, 400]);
  expect(ctx.hevyState.tokenRequests).toHaveLength(0);
});

test("a denied consent and a Hevy failure don't start a session", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { state, cookie } = await begin(ctx.app);
  const denied = await ctx.app.request(`/auth/hevy/callback?error=access_denied&state=${state}`, {
    headers: { cookie },
  });
  expect(denied.status).toBe(400);
  ctx.hevyState.tokenStatus = 500;
  const failed = await login(ctx.app);
  expect(failed.status).toBe(502);
  expect(failed.headers.getSetCookie().some((c) => c.startsWith("session="))).toBe(false);
});

test("api/me rejects missing, tampered and swapped cookies", async () => {
  const session = cookieFrom(await login(ctx.app), "session");
  const { cookie: stateCookie } = await begin(ctx.app);
  const swapped = stateCookie.replace("oauth_state=", "session=");
  for (const cookie of ["", session.replace("session=session", "session=sessiox"), swapped]) {
    expect((await ctx.app.request("/api/me", { headers: { cookie } })).status).toBe(401);
  }
});

test("a fresh token is returned as is; an expiring one is refreshed once and saved", async () => {
  await login(ctx.app);
  const [user] = await ctx.db.select().from(users);
  expect(await ctx.tokens.getAccessToken(user!.id)).toBe("access-1");

  await ctx.db.update(oauthTokens).set({ expiresAt: new Date(Date.now() + 30_000) });
  const results = await Promise.all([1, 2, 3].map(() => ctx.tokens.getAccessToken(user!.id)));
  expect(results).toEqual(["access-2", "access-2", "access-2"]);
  expect(ctx.hevyState.tokenRequests).toHaveLength(2);
  expect(ctx.hevyState.tokenRequests[1]).toMatchObject({ grant_type: "refresh_token", refresh_token: "refresh-1" });
  const [row] = await ctx.db.select().from(oauthTokens);
  expect(ctx.cipher.decrypt(row!.refreshTokenEnc)).toBe("refresh-2");
});

test("a rejected refresh asks for a reconnect; an outage does not", async () => {
  await login(ctx.app);
  const [user] = await ctx.db.select().from(users);
  await ctx.db.update(oauthTokens).set({ expiresAt: new Date(0) });
  ctx.hevyState.tokenStatus = 400;
  await expect(ctx.tokens.getAccessToken(user!.id)).rejects.toThrow(ReconnectRequiredError);
  ctx.hevyState.tokenStatus = 503;
  await expect(ctx.tokens.getAccessToken(user!.id)).rejects.toThrow("HTTP 503");
});

test("the cipher rejects altered data and bad keys", () => {
  const data = Buffer.from(ctx.cipher.encrypt("hello"), "base64");
  data[data.length - 1]! ^= 1;
  expect(() => ctx.cipher.decrypt(data.toString("base64"))).toThrow();
  expect(() => createTokenCipher("c2hvcnQ=")).toThrow("32 bytes");
});
