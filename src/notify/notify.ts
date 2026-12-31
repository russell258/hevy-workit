import { and, eq, inArray, lte, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { HOUSE_HEVY_ID } from "../challenges/starter.ts";
import { formatDue } from "../challenges/format.ts";
import type { Db } from "../db/client.ts";
import { challenges, invites, notifications, pairs, users } from "../db/schema.ts";

export type ChallengeEvent = "invited" | "accepted" | "active" | "needs_slot" | "due_soon" | "finished" | "missed" | "declined";

type Message = { to: "sender" | "recipient"; title: string; body: string };

type Facts = {
  title: string;
  sender: string;
  recipient: string;
  sharing: boolean;
  waiting: boolean;
  due: string;
  hits: number;
  total: number;
};

function messages(event: ChallengeEvent, f: Facts): Message[] {
  const to = (who: Message["to"], title: string, body: string): Message => ({ to: who, title, body });
  switch (event) {
    case "invited":
      return [to("recipient", `${f.sender} challenged you`, `"${f.title}" is waiting for your answer.`)];
    case "accepted":
      return [
        to("sender", `${f.recipient} accepted "${f.title}"`, f.waiting ? "It's in their queue, behind another challenge." : "Game on."),
      ];
    case "active":
      return [to("recipient", `${f.sender}'s challenge is in Hevy`, `"${f.title}" is ready in your routines. Due ${f.due}.`)];
    case "needs_slot":
      return [
        to("recipient", "Free up a routine to start", `Your 4 free Hevy routines are used, so "${f.title}" is waiting.`),
        to("sender", `${f.recipient} needs a free routine`, `"${f.title}" starts once they make room in Hevy.`),
      ];
    case "due_soon":
      return [to("recipient", `"${f.title}" is due soon`, `Finish it by ${f.due}.`)];
    case "finished":
      return [
        to("recipient", `"${f.title}" is done`, `${f.hits} of ${f.total} targets hit.${f.sharing ? ` ${f.sender} has been told.` : ""}`),
        to("sender", `${f.recipient} finished "${f.title}"`, `${f.hits} of ${f.total} targets hit.`),
      ];
    case "missed":
      return [
        to("recipient", `Time's up on "${f.title}"`, `${f.sender}'s challenge has ended.`),
        to("sender", `${f.recipient} missed "${f.title}"`, "The time ran out."),
      ];
    case "declined":
      return [to("sender", `${f.recipient} declined "${f.title}"`, "Maybe an easier one next time?")];
  }
}

/**
 * Adds an event to the inboxes of the people concerned. Pushes go out later, from `pushPending`.
 * Repeating an event for the same challenge does nothing. Senders hear nothing after "stop sharing".
 */
export async function notify(db: Db, challengeId: string, event: ChallengeEvent): Promise<void> {
  const sender = alias(users, "sender");
  const recipient = alias(users, "recipient");
  const [row] = await db
    .select({ challenge: challenges, sender, recipient, sharing: pairs.sharingEnabled })
    .from(challenges)
    .innerJoin(sender, eq(sender.id, challenges.senderId))
    .leftJoin(invites, eq(invites.challengeId, challenges.id))
    .innerJoin(recipient, eq(recipient.id, sql`coalesce(${challenges.recipientId}, ${invites.forUserId})`))
    .leftJoin(pairs, eq(pairs.id, challenges.pairId))
    .where(eq(challenges.id, challengeId));
  if (!row) return;
  // Without a pair nothing has been accepted yet, so there are no results to hold back.
  // Our own sender has nobody reading its inbox.
  const sharing = (row.sharing ?? true) && row.sender.hevyUserId !== HOUSE_HEVY_ID;
  const [other] = await db
    .select({ id: challenges.id })
    .from(challenges)
    .where(and(eq(challenges.recipientId, row.recipient.id), eq(challenges.status, "active")))
    .limit(1);

  const { challenge } = row;
  const facts: Facts = {
    title: challenge.title,
    sender: row.sender.username,
    recipient: row.recipient.username,
    sharing,
    waiting: other !== undefined && other.id !== challengeId,
    due: challenge.dueAt ? formatDue(challenge.dueAt, row.recipient.timeZone) : "",
    hits: challenge.result?.exercises.filter((e) => e.outcome === "hit").length ?? 0,
    total: challenge.spec.exercises.length,
  };
  const rows = messages(event, facts)
    .filter((m) => m.to === "recipient" || sharing)
    .map(({ to, title, body }) => ({ userId: row[to].id, challengeId, kind: event, title, body }));
  if (rows.length) await db.insert(notifications).values(rows).onConflictDoNothing();
}

/** Reminds a day ahead, or for short challenges when a quarter of the time is left. Under an hour gets no reminder. */
export async function remindDueSoon(db: Db): Promise<void> {
  const due = await db
    .select({ id: challenges.id })
    .from(challenges)
    .where(
      and(
        eq(challenges.status, "active"),
        sql`${challenges.dueInMinutes} >= 60`,
        lte(challenges.dueAt, sql`now() + least(interval '1 day', ${challenges.dueInMinutes} * interval '15 seconds')`),
        sql`not exists (select 1 from notifications n where n.challenge_id = ${challenges.id} and n.kind = 'due_soon')`,
      ),
    );
  for (const { id } of due) await notify(db, id, "due_soon");
}

export async function markRead(db: Db, userId: string, ids: string[]): Promise<void> {
  if (!ids.length) return;
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, userId), inArray(notifications.id, ids)));
}
