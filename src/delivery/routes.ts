import { and, eq, inArray, min } from "drizzle-orm";
import { Hono } from "hono";
import { requireUser } from "../auth/requireUser.ts";
import type { Sessions } from "../auth/session.ts";
import type { TokenStore } from "../auth/tokens.ts";
import type { Db } from "../db/client.ts";
import { challenges, users } from "../db/schema.ts";
import type { HevyClient } from "../hevy/client.ts";
import { notify } from "../notify/notify.ts";
import { looksFull } from "./slot.ts";

export type DeliveryRouteDeps = {
  db: Db;
  sessions: Sessions;
  tokens: Pick<TokenStore, "getAccessToken">;
  hevy: Pick<HevyClient, "getUserInfo" | "countRoutines" | "routineExists">;
  enqueueDelivery: (userId: string) => Promise<unknown>;
};

export function createDeliveryRoutes({ db, sessions, tokens, hevy, enqueueDelivery }: DeliveryRouteDeps) {
  const app = new Hono();
  const auth = requireUser(db, sessions);

  // A forecast for the accept screen. The real decision is made when the challenge is loaded.
  app.get("/api/delivery", auth, async (c) => {
    const [user] = await db.select().from(users).where(eq(users.id, c.var.user.id));
    const token = await tokens.getAccessToken(c.var.user.id);
    if (user!.slotRoutineId && (await hevy.routineExists(token, user!.slotRoutineId))) {
      return c.json({ forecast: "has_slot" });
    }
    return c.json({ forecast: (await looksFull(hevy, token)) ? "full" : "room" });
  });

  app.post("/api/delivery/retry", auth, async (c) => {
    await db.update(users).set({ deliveryError: null }).where(eq(users.id, c.var.user.id));
    await enqueueDelivery(c.var.user.id);
    return c.body(null, 204);
  });

  app.post("/api/challenges/:id{[0-9a-f-]{36}}/decline", auth, async (c) => {
    const me = c.var.user.id;
    const declined = await db.transaction(async (tx) => {
      const rows = await tx
        .update(challenges)
        .set({ status: "declined" })
        .where(
          and(
            eq(challenges.id, c.req.param("id")),
            eq(challenges.recipientId, me),
            inArray(challenges.status, ["queued", "active"]),
          ),
        )
        .returning({ id: challenges.id });
      for (const { id } of rows) await notify(tx, id, "declined");
      return rows;
    });
    if (!declined.length) return c.json({ error: "This challenge can't be declined any more" }, 409);
    await enqueueDelivery(me);
    return c.body(null, 204);
  });

  app.post("/api/challenges/:id{[0-9a-f-]{36}}/next", auth, async (c) => {
    const mine = and(eq(challenges.recipientId, c.var.user.id), eq(challenges.status, "queued"));
    const [front] = await db.select({ position: min(challenges.queuePosition) }).from(challenges).where(mine);
    const moved = await db
      .update(challenges)
      .set({ queuePosition: (front?.position ?? 0) - 1 })
      .where(and(mine, eq(challenges.id, c.req.param("id"))))
      .returning({ id: challenges.id });
    return moved.length ? c.body(null, 204) : c.json({ error: "This challenge isn't waiting any more" }, 409);
  });

  return app;
}
