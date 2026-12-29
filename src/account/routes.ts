import { Hono } from "hono";
import { requireUser } from "../auth/requireUser.ts";
import type { Sessions } from "../auth/session.ts";
import { emptySlot, eraseUser, type EraseDeps } from "./erase.ts";

export type AccountDeps = EraseDeps & { sessions: Sessions };

export function createAccountRoutes(deps: AccountDeps) {
  const app = new Hono();

  app.post("/api/account/delete", requireUser(deps.db, deps.sessions), async (c) => {
    const routineEmptied = await emptySlot(deps, c.var.user.id);
    await eraseUser(deps, c.var.user.id);
    deps.sessions.end(c);
    return c.json({ routineEmptied });
  });

  return app;
}
