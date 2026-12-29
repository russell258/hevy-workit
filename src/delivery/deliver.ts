import { and, asc, eq, isNull, lte, sql } from "drizzle-orm";
import { lostAccess, type TokenStore } from "../auth/tokens.ts";
import type { Db } from "../db/client.ts";
import { challenges, slotLoads, users } from "../db/schema.ts";
import { notify, remindDueSoon } from "../notify/notify.ts";
import { IDLE_NOTES, IDLE_TITLE, blankRoutine, challengeRoutine, idleRoutine, writeSlot, type SlotHevy } from "./slot.ts";

export type DeliveryDeps = { db: Db; tokens: Pick<TokenStore, "getAccessToken">; hevy: SlotHevy };

/** Reordered first, then the shortest time limit, then the oldest. */
export const queueOrder = [
  sql`${challenges.queuePosition} asc nulls last`,
  asc(challenges.dueInMinutes),
  asc(challenges.createdAt),
];

/**
 * Brings a user's Hevy account in line with their queue: loads the next challenge if none is active,
 * or marks the slot idle if nothing is waiting. Safe to run again at any time.
 */
export async function deliverNext(deps: DeliveryDeps, userId: string): Promise<void> {
  const { db } = deps;
  const byUser = eq(users.id, userId);
  try {
    let outcome: Step;
    do outcome = await step(deps, userId);
    while (outcome === "again");
    await db.update(users).set({ deliveryError: outcome === "full" ? "full" : null }).where(byUser);
  } catch (err) {
    const final = lostAccess(err);
    await db.update(users).set({ deliveryError: final ? "reconnect" : "hevy" }).where(byUser);
    if (!final) throw err;
  }
}

/** "again": the queue changed meanwhile. "full": a free account has no routine left, so the challenge keeps waiting. */
type Step = "done" | "again" | "full";

async function step({ db, tokens, hevy }: DeliveryDeps, userId: string): Promise<Step> {
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user) return "done";
  const [active] = await db
    .select({ id: challenges.id })
    .from(challenges)
    .where(and(eq(challenges.recipientId, userId), eq(challenges.status, "active")));
  if (active) return "done";

  const [next] = await db
    .select({ challenge: challenges, sender: users.username })
    .from(challenges)
    .innerJoin(users, eq(users.id, challenges.senderId))
    .where(and(eq(challenges.recipientId, userId), eq(challenges.status, "queued")))
    .orderBy(...queueOrder)
    .limit(1);

  const currentLoad = and(eq(slotLoads.userId, userId), isNull(slotLoads.unloadedAt));
  if (!next) {
    const [load] = await db
      .select({ challenge: challenges })
      .from(slotLoads)
      .innerJoin(challenges, eq(challenges.id, slotLoads.challengeId))
      .where(currentLoad);
    if (!load && !user.slotNeedsClearing) return "done";
    const token = await tokens.getAccessToken(userId);
    // If the user deleted the routine there is nothing to clear.
    if (user.slotRoutineId && (await hevy.routineExists(token, user.slotRoutineId))) {
      await hevy.updateRoutine(token, user.slotRoutineId, load ? idleRoutine(load.challenge) : blankRoutine(IDLE_TITLE, IDLE_NOTES));
    }
    await db.update(slotLoads).set({ unloadedAt: new Date() }).where(currentLoad);
    await db.update(users).set({ slotNeedsClearing: false }).where(eq(users.id, userId));
    return "done";
  }

  const activatedAt = new Date();
  const dueAt = new Date(activatedAt.getTime() + next.challenge.dueInMinutes * 60_000);
  const token = await tokens.getAccessToken(userId);
  const routine = challengeRoutine(next.challenge, next.sender, dueAt, user);
  if (!(await writeSlot({ db, hevy }, token, user, routine))) {
    await notify(db, next.challenge.id, "needs_slot");
    return "full";
  }

  return db.transaction(async (tx) => {
    const loadedAt = new Date();
    await tx.update(slotLoads).set({ unloadedAt: loadedAt }).where(currentLoad);
    await tx.insert(slotLoads).values({ userId, challengeId: next.challenge.id, loadedAt });
    await tx.update(users).set({ slotNeedsClearing: false }).where(eq(users.id, userId));
    const activated = await tx
      .update(challenges)
      .set({ status: "active", activatedAt, dueAt })
      .where(and(eq(challenges.id, next.challenge.id), eq(challenges.status, "queued")))
      .returning({ id: challenges.id });
    if (!activated.length) return "again";
    await notify(tx, next.challenge.id, "active");
    return "done";
  });
}

/** Marks overdue challenges as missed, sends reminders, then lists everyone whose Hevy account is behind their queue. */
export async function sweep(db: Db): Promise<string[]> {
  await db.transaction(async (tx) => {
    const missed = await tx
      .update(challenges)
      .set({ status: "missed" })
      .where(and(eq(challenges.status, "active"), lte(challenges.dueAt, new Date())))
      .returning({ id: challenges.id });
    for (const { id } of missed) await notify(tx, id, "missed");
  });
  await remindDueSoon(db);
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        isNull(users.deliveryError),
        sql`not exists (select 1 from challenges c where c.recipient_id = ${users.id} and c.status = 'active')`,
        sql`(exists (select 1 from challenges c where c.recipient_id = ${users.id} and c.status = 'queued')
          or ${users.slotNeedsClearing}
          or exists (select 1 from slot_loads l where l.user_id = ${users.id} and l.unloaded_at is null))`,
      ),
    );
  return rows.map((r) => r.id);
}
