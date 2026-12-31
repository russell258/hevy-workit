import { randomBytes } from "node:crypto";
import { Hono } from "hono";
import type { Db } from "../db/client.ts";
import type { HevyClient } from "../hevy/client.ts";
import type { HevyOAuth } from "../hevy/oauth.ts";
import { requireUser } from "./requireUser.ts";
import type { Sessions } from "./session.ts";
import type { TokenStore } from "./tokens.ts";

export type AuthDeps = {
  db: Db;
  oauth: HevyOAuth;
  hevy: HevyClient;
  tokens: TokenStore;
  sessions: Sessions;
  /** Sends a first challenge to people who come without one. */
  giveStarter?: (userId: string) => Promise<void>;
};

// Only our own invite pages, so the login link can't be used to redirect people elsewhere.
const safeNext = (next: string | undefined) => (next && /^\/i\/[\w-]+$/.test(next) ? next : "/");

export function createAuthRoutes({ db, oauth, hevy, tokens, sessions, giveStarter }: AuthDeps) {
  const app = new Hono();

  app.get("/auth/hevy/start", async (c) => {
    const state = randomBytes(32).toString("hex");
    await sessions.setState(c, state, safeNext(c.req.query("next")));
    return c.redirect(oauth.authorizeUrl(state));
  });

  app.get("/auth/hevy/callback", async (c) => {
    const { code, state } = c.req.query();
    const expected = await sessions.takeState(c);
    if (!expected || state !== expected.state) return c.text("This login link has expired. Please try again.", 400);
    if (!code) return c.text("Hevy was not connected. You can close this page or try again.", 400);

    try {
      const tokenSet = await oauth.exchangeCode(code);
      const hevyUser = await hevy.getUserInfo(tokenSet.accessToken);
      const userId = await tokens.saveLogin(hevyUser, tokenSet);
      await sessions.start(c, userId);
      // People who follow a friend's link already have a challenge to do. A failure here must not stop the login.
      if (expected.next === "/") {
        await giveStarter?.(userId).catch((err) => console.error("Couldn't send the starter challenge:", err instanceof Error ? err.message : "unknown error"));
      }
    } catch (err) {
      console.error("Hevy login failed:", err instanceof Error ? err.message : "unknown error");
      return c.text("We couldn't connect to Hevy. Please try again.", 502);
    }
    return c.redirect(expected.next);
  });

  app.post("/auth/logout", (c) => {
    sessions.end(c);
    return c.body(null, 204);
  });

  app.get("/api/me", requireUser(db, sessions), (c) => c.json(c.var.user));

  return app;
}
