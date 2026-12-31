import { and, eq, inArray, isNull, or } from "drizzle-orm";
import type { TokenStore } from "../auth/tokens.ts";
import type { Db } from "../db/client.ts";
import { HOUSE_HEVY_ID } from "../challenges/starter.ts";
import { challenges, invites, notifications, slotLoads, users } from "../db/schema.ts";
import { blankRoutine } from "../delivery/slot.ts";
import type { HevyClient } from "../hevy/client.ts";

export type EraseDeps = {
  db: Db;
  tokens: Pick<TokenStore, "getAccessToken">;
  hevy: Pick<HevyClient, "routineExists" | "updateRoutine">;
  enqueueDelivery: (userId: string) => Promise<unknown>;
};

/** Hevy has no way to delete a routine, so ours is emptied instead. Returns false if that failed. */
export async function emptySlot({ db, tokens, hevy }: EraseDeps, userId: string): Promise<boolean> {
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user?.slotRoutineId) return true;
  try {
    const token = await tokens.getAccessToken(userId);
    if (await hevy.routineExists(token, user.slotRoutineId)) {
      const routine = blankRoutine("You can delete this routine", "Workout Challenge no longer uses it.");
      await hevy.updateRoutine(token, user.slotRoutineId, routine);
    }
    return true;
  } catch (err) {
    console.error("Couldn't empty a slot before deletion:", err instanceof Error ? err.message : "unknown error");
    return false;
  }
}

/** Deletes the user and everything about them, including what other people could see. */
export async function eraseUser({ db, enqueueDelivery }: EraseDeps, userId: string): Promise<void> {
  const affected = await db.transaction(async (tx) => {
    // Their starter challenge was made only for them.
    const starters = await tx
      .select({ id: challenges.id })
      .from(challenges)
      .innerJoin(users, eq(users.id, challenges.senderId))
      .leftJoin(invites, eq(invites.challengeId, challenges.id))
      .where(and(eq(users.hevyUserId, HOUSE_HEVY_ID), or(eq(challenges.recipientId, userId), eq(invites.forUserId, userId))));
    if (starters.length) await tx.delete(challenges).where(inArray(challenges.id, starters.map((c) => c.id)));

    // Challenges they received belong to the sender, so those stay, without any trace of how it went.
    const received = await tx
      .update(challenges)
      .set({
        status: "cancelled",
        result: null,
        completedAt: null,
        completedWorkoutId: null,
        activatedAt: null,
        dueAt: null,
      })
      .where(eq(challenges.recipientId, userId))
      .returning({ id: challenges.id });
    if (received.length) {
      await tx.delete(notifications).where(inArray(notifications.challengeId, received.map((c) => c.id)));
    }

    // Challenges they sent disappear with them, also from the Hevy routines they're loaded in.
    const loadedElsewhere = await tx
      .select({ userId: slotLoads.userId })
      .from(slotLoads)
      .innerJoin(challenges, eq(challenges.id, slotLoads.challengeId))
      .where(and(eq(challenges.senderId, userId), isNull(slotLoads.unloadedAt)));
    const ids = loadedElsewhere.map((l) => l.userId);
    if (ids.length) await tx.update(users).set({ slotNeedsClearing: true }).where(inArray(users.id, ids));

    await tx.delete(users).where(eq(users.id, userId));
    return ids;
  });
  for (const id of affected) await enqueueDelivery(id);
}
