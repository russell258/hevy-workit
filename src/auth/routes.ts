import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import type { Db } from "../db/client.ts";
import { users } from "../db/schema.ts";
import type { HevyClient } from "../hevy/client.ts";
import type { HevyOAuth } from "../hevy/oauth.ts";
import type { Sessions } from "./session.ts";
import type { TokenStore } from "./tokens.ts";

export type AuthDeps = {
  db: Db;
  oauth: HevyOAuth;
  hevy: HevyClient;
  tokens: TokenStore;
  sessions: Sessions;
};

export function createAuthRoutes({ db, oauth, hevy, tokens, sessions }: AuthDeps) {
  const app = new Hono();

  app.get("/auth/hevy/start", async (c) => {
    const state = randomBytes(32).toString("hex");
    await sessions.setState(c, state);
    return c.redirect(oauth.authorizeUrl(state));
  });

  app.get("/auth/hevy/callback", async (c) => {
    const { code, state } = c.req.query();
    const expected = await sessions.takeState(c);
    if (!expected || state !== expected) return c.text("This login link has expired. Please try again.", 400);
    if (!code) return c.text("Hevy was not connected. You can close this page or try again.", 400);

    try {
      const tokenSet = await oauth.exchangeCode(code);
      const hevyUser = await hevy.getUserInfo(tokenSet.accessToken);
      await sessions.start(c, await tokens.saveLogin(hevyUser, tokenSet));
    } catch (err) {
      console.error("Hevy login failed:", err instanceof Error ? err.message : "unknown error");
      return c.text("We couldn't connect to Hevy. Please try again.", 502);
    }
    return c.redirect("/api/me");
  });

  app.post("/auth/logout", (c) => {
    sessions.end(c);
    return c.body(null, 204);
  });

  app.get("/api/me", async (c) => {
    const userId = await sessions.userId(c);
    const [user] = userId
      ? await db
          .select({ id: users.id, username: users.username, isPro: users.isPro, units: users.units })
          .from(users)
          .where(eq(users.id, userId))
      : [];
    return user ? c.json(user) : c.json({ error: "not signed in" }, 401);
  });

  return app;
}
