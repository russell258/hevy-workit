import { and, desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { requireUser } from "../auth/requireUser.ts";
import type { Sessions } from "../auth/session.ts";
import type { Db } from "../db/client.ts";
import { notifications, pushSubscriptions } from "../db/schema.ts";
import { markRead } from "./notify.ts";
import { isPushEndpoint } from "./push.ts";

export type NotifyDeps = { db: Db; sessions: Sessions; pushPublicKey: string };

const key = (bytes: number) =>
  z.string().refine((v) => /^[\w-]+=*$/.test(v) && Buffer.from(v, "base64url").length === bytes);
const subscriptionSchema = z.object({
  endpoint: z.string().max(1000).refine(isPushEndpoint),
  keys: z.object({ p256dh: key(65), auth: key(16) }),
});
const readSchema = z.object({ ids: z.array(z.uuid()).max(50) });

export function createNotifyRoutes({ db, sessions, pushPublicKey }: NotifyDeps) {
  const app = new Hono();
  const auth = requireUser(db, sessions);
  const limit = bodyLimit({ maxSize: 4096 });

  app.get("/api/notifications", auth, async (c) => {
    const items = await db
      .select({
        id: notifications.id,
        title: notifications.title,
        body: notifications.body,
        createdAt: notifications.createdAt,
        readAt: notifications.readAt,
      })
      .from(notifications)
      .where(eq(notifications.userId, c.var.user.id))
      .orderBy(desc(notifications.createdAt))
      .limit(50);
    return c.json({ items });
  });

  app.post("/api/notifications/read", auth, limit, async (c) => {
    const parsed = readSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "Invalid request" }, 400);
    await markRead(db, c.var.user.id, parsed.data.ids);
    return c.body(null, 204);
  });

  app.get("/api/push/key", auth, (c) => c.json({ publicKey: pushPublicKey }));

  app.post("/api/push/subscribe", auth, limit, async (c) => {
    const parsed = subscriptionSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "This browser's notifications aren't supported" }, 400);
    const { endpoint, keys } = parsed.data;
    // The same browser can be used by someone else later; the latest login owns it.
    const device = { userId: c.var.user.id, ...keys };
    await db
      .insert(pushSubscriptions)
      .values({ endpoint, ...device })
      .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: device });
    return c.body(null, 204);
  });

  app.post("/api/push/unsubscribe", auth, limit, async (c) => {
    const { endpoint } = (await c.req.json().catch(() => null)) ?? {};
    if (typeof endpoint !== "string") return c.json({ error: "Invalid request" }, 400);
    await db
      .delete(pushSubscriptions)
      .where(and(eq(pushSubscriptions.endpoint, endpoint), eq(pushSubscriptions.userId, c.var.user.id)));
    return c.body(null, 204);
  });

  return app;
}
