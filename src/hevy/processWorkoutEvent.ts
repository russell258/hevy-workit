import { eq } from "drizzle-orm";
import { lostAccess, type TokenStore } from "../auth/tokens.ts";
import type { Db } from "../db/client.ts";
import { webhookEvents } from "../db/schema.ts";
import { completeSlotChallenge } from "../matching/slot.ts";
import type { HevyClient } from "./client.ts";

export type WorkoutEventDeps = {
  db: Db;
  tokens: Pick<TokenStore, "getAccessToken">;
  hevy: Pick<HevyClient, "getWorkout">;
  enqueueDelivery: (userId: string) => Promise<unknown>;
};

export async function processWorkoutEvent({ db, tokens, hevy, enqueueDelivery }: WorkoutEventDeps, eventId: string): Promise<void> {
  const byId = eq(webhookEvents.id, eventId);
  const [event] = await db.select().from(webhookEvents).where(byId);
  if (!event || event.processedAt) return;

  try {
    const workout = await hevy.getWorkout(await tokens.getAccessToken(event.userId), event.workoutId);
    if (await completeSlotChallenge(db, event.userId, workout)) await enqueueDelivery(event.userId);
    await db.update(webhookEvents).set({ processedAt: new Date(), error: null }).where(byId);
  } catch (err) {
    const error = err instanceof Error ? err.message : "unknown error";
    const final = lostAccess(err);
    await db.update(webhookEvents).set({ error, processedAt: final ? new Date() : null }).where(byId);
    if (!final) throw err;
  }
}
