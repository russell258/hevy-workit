import { eq } from "drizzle-orm";
import { ReconnectRequiredError, type TokenStore } from "../auth/tokens.ts";
import type { Db } from "../db/client.ts";
import { webhookEvents } from "../db/schema.ts";
import { HevyApiError, type HevyClient } from "./client.ts";

export type WorkoutEventDeps = {
  db: Db;
  tokens: Pick<TokenStore, "getAccessToken">;
  hevy: Pick<HevyClient, "getWorkout">;
};

const lostAccess = (err: unknown) =>
  err instanceof ReconnectRequiredError || (err instanceof HevyApiError && (err.status === 401 || err.status === 403));

export async function processWorkoutEvent({ db, tokens, hevy }: WorkoutEventDeps, eventId: string): Promise<void> {
  const byId = eq(webhookEvents.id, eventId);
  const [event] = await db.select().from(webhookEvents).where(byId);
  if (!event || event.processedAt) return;

  try {
    await hevy.getWorkout(await tokens.getAccessToken(event.userId), event.workoutId);
    await db.update(webhookEvents).set({ processedAt: new Date(), error: null }).where(byId);
  } catch (err) {
    const error = err instanceof Error ? err.message : "unknown error";
    const final = lostAccess(err);
    await db.update(webhookEvents).set({ error, processedAt: final ? new Date() : null }).where(byId);
    if (!final) throw err;
  }
}
