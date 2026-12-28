import { eq } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import type { Db } from "../db/client.ts";
import { users } from "../db/schema.ts";
import type { Sessions } from "./session.ts";

export type SessionUser = { id: string; username: string; isPro: boolean; units: string };

export const requireUser = (db: Db, sessions: Sessions) =>
  createMiddleware<{ Variables: { user: SessionUser } }>(async (c, next) => {
    const userId = await sessions.userId(c);
    const [user] = userId
      ? await db
          .select({ id: users.id, username: users.username, isPro: users.isPro, units: users.units })
          .from(users)
          .where(eq(users.id, userId))
      : [];
    if (!user) return c.json({ error: "not signed in" }, 401);
    c.set("user", user);
    await next();
  });
