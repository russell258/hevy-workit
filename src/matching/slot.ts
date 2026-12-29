import { and, desc, eq, gt, inArray, isNull, lte, or } from "drizzle-orm";
import type { Db } from "../db/client.ts";
import { challenges, slotLoads, users } from "../db/schema.ts";
import type { HevyWorkout } from "../hevy/client.ts";
import { notify } from "../notify/notify.ts";
import { scoreWorkout } from "./score.ts";

/** Finishes the challenge that was in the user's slot when this workout started. Returns whether there was one. */
export async function completeSlotChallenge(db: Db, userId: string, workout: HevyWorkout): Promise<boolean> {
  if (!workout.routine_id) return false;
  const startedAt = new Date(workout.start_time);
  const [match] = await db
    .select({ challenge: challenges })
    .from(slotLoads)
    .innerJoin(users, eq(users.id, slotLoads.userId))
    .innerJoin(challenges, eq(challenges.id, slotLoads.challengeId))
    .where(
      and(
        eq(slotLoads.userId, userId),
        eq(users.slotRoutineId, workout.routine_id),
        lte(slotLoads.loadedAt, startedAt),
        or(isNull(slotLoads.unloadedAt), gt(slotLoads.unloadedAt, startedAt)),
        gt(challenges.dueAt, startedAt),
      ),
    )
    .orderBy(desc(slotLoads.loadedAt))
    .limit(1);
  const score = match && scoreWorkout(match.challenge.spec, workout);
  if (!score) return false;

  // "missed" counts too: the workout started in time but ended after the deadline had passed.
  return db.transaction(async (tx) => {
    const finished = await tx
      .update(challenges)
      .set({ ...score, completedAt: new Date(workout.end_time), completedWorkoutId: workout.id })
      .where(and(eq(challenges.id, match.challenge.id), inArray(challenges.status, ["active", "missed"])))
      .returning({ id: challenges.id });
    if (!finished.length) return false;
    await notify(tx, match.challenge.id, "finished");
    return true;
  });
}
