import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { Db } from "../db/client.ts";
import { users, webhookEvents } from "../db/schema.ts";

export type WebhookDeps = {
  db: Db;
  webhookSecret: string;
  enqueueWorkoutEvent: (eventId: string) => Promise<unknown>;
};

export function isValidSignature(rawBody: Buffer, header: string | undefined, secret: string): boolean {
  const hex = header?.match(/^sha256=([0-9a-f]{64})$/i)?.[1];
  if (!hex) return false;
  return timingSafeEqual(Buffer.from(hex, "hex"), createHmac("sha256", secret).update(rawBody).digest());
}

function parseWorkoutCreated(rawBody: Buffer): { workoutId: string; hevyUserId: string } | null {
  try {
    const body = JSON.parse(rawBody.toString("utf8"));
    return body?.type === "workout.created" && typeof body.workoutId === "string" && typeof body.userId === "string"
      ? { workoutId: body.workoutId, hevyUserId: body.userId }
      : null;
  } catch {
    return null;
  }
}

export function createWebhookRoutes({ db, webhookSecret, enqueueWorkoutEvent }: WebhookDeps) {
  const app = new Hono();

  app.post("/webhooks/hevy", bodyLimit({ maxSize: 64 * 1024 }), async (c) => {
    const rawBody = Buffer.from(await c.req.arrayBuffer());
    if (!isValidSignature(rawBody, c.req.header("hevy-signature"), webhookSecret)) {
      return c.json({ error: "invalid signature" }, 401);
    }

    // Hevy removes the webhook URL after repeated failures, so signed events we can't use still get a 200.
    const payload = parseWorkoutCreated(rawBody);
    if (!payload) return c.json({ status: "ignored" });
    const [user] = await db.select({ id: users.id }).from(users).where(eq(users.hevyUserId, payload.hevyUserId));
    if (!user) return c.json({ status: "ignored" });

    const key = { workoutId: payload.workoutId, userId: user.id };
    await db.insert(webhookEvents).values(key).onConflictDoNothing();
    const [event] = await db
      .select({ id: webhookEvents.id, processedAt: webhookEvents.processedAt })
      .from(webhookEvents)
      .where(and(eq(webhookEvents.workoutId, key.workoutId), eq(webhookEvents.userId, key.userId)));
    // A redelivery is queued again until processed, in case the first attempt failed between insert and enqueue.
    if (event && !event.processedAt) await enqueueWorkoutEvent(event.id);
    return c.json({ status: "ok" });
  });

  return app;
}
