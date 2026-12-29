import { and, asc, eq, gt, sql } from "drizzle-orm";
import { count } from "drizzle-orm/sql";
import type { Db } from "../db/client.ts";
import { challenges, invites, users } from "../db/schema.ts";
import type { Friend } from "./metrics.ts";

/** Unanswered challenges one person can have waiting with the same friend. */
export const MAX_UNANSWERED = 5;

/** People who accepted a challenge from this user or the other way round, except those who stopped sharing with them. */
export const friendsOf = (db: Db, userId: string): Promise<Friend[]> =>
  db
    .select({ id: users.id, username: users.username })
    .from(users)
    .where(
      and(
        sql`exists (select 1 from pairs p where (p.sender_id = ${userId} and p.recipient_id = ${users.id})
          or (p.recipient_id = ${userId} and p.sender_id = ${users.id}))`,
        sql`not exists (select 1 from pairs p
          where p.sender_id = ${userId} and p.recipient_id = ${users.id} and not p.sharing_enabled)`,
      ),
    )
    .orderBy(asc(users.username));

export async function countUnanswered(db: Db, senderId: string, toUserId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(invites)
    .innerJoin(challenges, eq(challenges.id, invites.challengeId))
    .where(
      and(
        eq(challenges.senderId, senderId),
        eq(invites.forUserId, toUserId),
        eq(challenges.status, "pending"),
        gt(invites.expiresAt, new Date()),
      ),
    );
  return row!.n;
}
