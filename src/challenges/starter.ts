import { and, eq, or } from "drizzle-orm";
import type { Db } from "../db/client.ts";
import { challenges, invites, users } from "../db/schema.ts";
import { notify } from "../notify/notify.ts";
import { newInviteToken } from "./invites.ts";
import type { Exercise } from "./metrics.ts";

/** Our own sender, so a new user can try everything alone. It has no Hevy account, and nobody can log in as it. */
export const HOUSE_HEVY_ID = "house";
const HOUSE_NAME = "Workout Challenge";

/** Needs no equipment and takes about a minute. The first one in Hevy's list is used. */
const EXERCISES = ["Squat (Bodyweight)", "Push Up", "Sit Up"];
const REPS = 10;
const DUE_IN_MINUTES = 7 * 24 * 60;

export async function isHouse(db: Pick<Db, "select">, userId: string): Promise<boolean> {
  const rows = await db.select({ id: users.id }).from(users).where(and(eq(users.id, userId), eq(users.hevyUserId, HOUSE_HEVY_ID)));
  return rows.length > 0;
}

/** Whether they have ever made, accepted or been sent a challenge, an earlier starter included. */
async function hasHistory(db: Pick<Db, "select">, userId: string): Promise<boolean> {
  const rows = await db
    .select({ id: challenges.id })
    .from(challenges)
    .leftJoin(invites, eq(invites.challengeId, challenges.id))
    .where(or(eq(challenges.senderId, userId), eq(challenges.recipientId, userId), eq(invites.forUserId, userId)))
    .limit(1);
  return rows.length > 0;
}

/** Sends a first challenge to someone who has none. They still have to accept it. Safe to call at every login. */
export async function giveStarter(db: Db, userId: string, loadExercises: () => Promise<Exercise[]>): Promise<void> {
  if (await hasHistory(db, userId)) return;
  const available = await loadExercises();
  const exercise = EXERCISES.map((title) => available.find((e) => e.title === title && e.type === "reps_only")).find(Boolean);
  if (!exercise) throw new Error("None of the starter exercises are in Hevy's list");

  await db.transaction(async (tx) => {
    // Two logins at once must not send two.
    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update");
    if (await hasHistory(tx, userId)) return;
    const [house] = await tx
      .insert(users)
      .values({ hevyUserId: HOUSE_HEVY_ID, username: HOUSE_NAME })
      .onConflictDoUpdate({ target: users.hevyUserId, set: { username: HOUSE_NAME } })
      .returning({ id: users.id });
    const { id: templateId, title, type } = exercise;
    const [challenge] = await tx
      .insert(challenges)
      .values({
        senderId: house!.id,
        title: "Your first challenge",
        message: "One set, no equipment, about a minute. See how it works before you challenge a friend.",
        dueInMinutes: DUE_IN_MINUTES,
        spec: { exercises: [{ templateId, title, type, sets: 1, reps: REPS }] },
      })
      .returning({ id: challenges.id });
    await tx.insert(invites).values({ challengeId: challenge!.id, forUserId: userId, ...newInviteToken() });
    await notify(tx, challenge!.id, "invited");
  });
}
