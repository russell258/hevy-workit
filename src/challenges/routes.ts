import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { requireUser } from "../auth/requireUser.ts";
import type { Sessions } from "../auth/session.ts";
import type { TokenStore } from "../auth/tokens.ts";
import type { Db } from "../db/client.ts";
import { challenges, invites, pairs, users } from "../db/schema.ts";
import { MAX_UNANSWERED, countUnanswered, friendsOf } from "./friends.ts";
import { newInviteToken } from "./invites.ts";
import { HOUSE_HEVY_ID } from "./starter.ts";
import { queueOrder } from "../delivery/deliver.ts";
import { notify } from "../notify/notify.ts";
import type { ExerciseCatalog } from "./catalog.ts";
import { LIMITS, targetsProblem, type ChallengeExercise, type ChallengeResult } from "./metrics.ts";

export type ChallengeDeps = {
  db: Db;
  sessions: Sessions;
  tokens: Pick<TokenStore, "getAccessToken">;
  catalog: ExerciseCatalog;
  enqueueDelivery: (userId: string) => Promise<unknown>;
};

const whole = (max: number) => z.number().int().min(1).max(max);

const createSchema = z.object({
  toUserId: z.uuid().optional(),
  title: z.string().trim().min(1).max(LIMITS.title),
  message: z.string().trim().max(LIMITS.message).default(""),
  dueInMinutes: whole(LIMITS.dueInMinutes),
  exercises: z
    .array(
      z.strictObject({
        templateId: z.string(),
        sets: whole(LIMITS.sets),
        reps: whole(LIMITS.reps).optional(),
        weightKg: z.number().positive().max(LIMITS.weightKg).optional(),
        durationSeconds: whole(LIMITS.durationSeconds).optional(),
        distanceMeters: z.number().positive().max(LIMITS.distanceMeters).optional(),
      }),
    )
    .min(1)
    .max(LIMITS.exercises),
});

const summary = {
  id: challenges.id,
  title: challenges.title,
  message: challenges.message,
  spec: challenges.spec,
  dueInMinutes: challenges.dueInMinutes,
  status: challenges.status,
  createdAt: challenges.createdAt,
};

const outcomesOnly = (result: ChallengeResult | null): ChallengeResult | null =>
  result && { exercises: result.exercises.map(({ templateId, outcome }) => ({ templateId, outcome })) };

export function createChallengeRoutes({ db, sessions, tokens, catalog, enqueueDelivery }: ChallengeDeps) {
  const app = new Hono();
  const auth = requireUser(db, sessions);

  app.get("/api/exercises", auth, async (c) => {
    const exercises = await catalog.get(() => tokens.getAccessToken(c.var.user.id));
    c.header("Cache-Control", "private, max-age=3600");
    return c.json({ exercises });
  });

  app.get("/api/challenges", auth, async (c) => {
    const me = c.var.user.id;
    // Place in the recipient's whole queue, counting the active challenge as #1.
    // The outer column is spelled out because Drizzle drops the table name in select fields.
    const waiting = db
      .select({
        id: challenges.id,
        place: sql<number>`(row_number() over (partition by ${challenges.recipientId} order by ${sql.join(queueOrder, sql`, `)})
          + (select count(*) from challenges a where a.recipient_id = "challenges"."recipient_id" and a.status = 'active'))::int`.as("place"),
      })
      .from(challenges)
      .where(eq(challenges.status, "queued"))
      .as("waiting");
    const progress = {
      dueAt: challenges.dueAt,
      completedAt: challenges.completedAt,
      result: challenges.result,
      place: waiting.place,
    };
    const friend = alias(users, "friend");
    const [sentRows, received, [account], requests] = await Promise.all([
      db
        .select({
          ...summary,
          ...progress,
          recipient: users.username,
          deliveryError: users.deliveryError,
          sharing: pairs.sharingEnabled,
          shareLevel: pairs.shareLevel,
          invite: { token: invites.token, expiresAt: invites.expiresAt },
          sentTo: friend.username,
        })
        .from(challenges)
        .leftJoin(invites, eq(invites.challengeId, challenges.id))
        .leftJoin(friend, eq(friend.id, invites.forUserId))
        .leftJoin(pairs, eq(pairs.id, challenges.pairId))
        .leftJoin(users, eq(users.id, pairs.recipientId))
        .leftJoin(waiting, eq(waiting.id, challenges.id))
        .where(eq(challenges.senderId, me))
        .orderBy(desc(challenges.createdAt)),
      db
        .select({ ...summary, ...progress, sender: users.username, starter: sql<boolean>`${users.hevyUserId} = ${HOUSE_HEVY_ID}` })
        .from(challenges)
        .innerJoin(users, eq(users.id, challenges.senderId))
        .leftJoin(waiting, eq(waiting.id, challenges.id))
        .where(eq(challenges.recipientId, me))
        .orderBy(
          sql`case ${challenges.status} when 'active' then 0 when 'queued' then 1 else 2 end`,
          sql`${waiting.place} nulls last`,
          desc(challenges.createdAt),
        ),
      db.select({ deliveryError: users.deliveryError }).from(users).where(eq(users.id, me)),
      db
        .select({ ...summary, sender: users.username, token: invites.token })
        .from(invites)
        .innerJoin(challenges, eq(challenges.id, invites.challengeId))
        .innerJoin(users, eq(users.id, challenges.senderId))
        .where(and(eq(invites.forUserId, me), eq(challenges.status, "pending"), gt(invites.expiresAt, new Date())))
        .orderBy(desc(challenges.createdAt)),
    ]);
    // After "stop sharing" the sender learns nothing more about how it's going.
    const sent = sentRows.map(({ sharing, shareLevel, deliveryError, ...row }) =>
      sharing === false
        ? { ...row, status: "hidden", needsSlot: false, dueAt: null, place: null, completedAt: null, result: null }
        : { ...row, needsSlot: row.place === 1 && deliveryError === "full", result: shareLevel === "detailed" ? row.result : outcomesOnly(row.result) },
    );
    return c.json({ sent, received, requests, deliveryError: account!.deliveryError });
  });

  app.post("/api/challenges/:id{[0-9a-f-]{36}}/invite", auth, async (c) => {
    const [challenge] = await db
      .select({ id: challenges.id })
      .from(challenges)
      .where(
        and(
          eq(challenges.id, c.req.param("id")),
          eq(challenges.senderId, c.var.user.id),
          eq(challenges.status, "pending"),
        ),
      );
    if (!challenge) return c.json({ error: "This challenge can't be sent" }, 404);
    const link = newInviteToken();
    await db
      .insert(invites)
      .values({ challengeId: challenge.id, ...link })
      .onConflictDoUpdate({ target: invites.challengeId, set: link, setWhere: isNull(invites.acceptedBy) });
    return c.json(link);
  });

  app.post("/api/challenges/:id{[0-9a-f-]{36}}/delete", auth, async (c) => {
    const mine = and(eq(challenges.id, c.req.param("id")), eq(challenges.senderId, c.var.user.id));
    const deleted = await db.transaction(async (tx) => {
      // Accepting locks the invite first too. Waiting for it here shows whether someone just accepted.
      await tx
        .select({ id: invites.id })
        .from(invites)
        .innerJoin(challenges, eq(challenges.id, invites.challengeId))
        .where(mine)
        .for("update", { of: invites });
      return tx.delete(challenges).where(and(mine, eq(challenges.status, "pending"))).returning({ id: challenges.id });
    });
    if (!deleted.length) return c.json({ error: "This challenge can't be deleted any more" }, 409);
    return c.body(null, 204);
  });

  app.post("/api/challenges", auth, bodyLimit({ maxSize: 32 * 1024 }), async (c) => {
    const parsed = createSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      const issue = parsed.error.issues[0]!;
      return c.json({ error: `${issue.path.join(".") || "request"}: ${issue.message}` }, 400);
    }
    const { exercises: requested, toUserId, ...fields } = parsed.data;
    const me = c.var.user.id;
    if (toUserId) {
      if (!(await friendsOf(db, me)).some((f) => f.id === toUserId)) {
        return c.json({ error: "You can't send to this person directly. Use a link instead." }, 400);
      }
      if ((await countUnanswered(db, me, toUserId)) >= MAX_UNANSWERED) {
        return c.json({ error: "They still have several challenges from you to answer" }, 400);
      }
    }

    // Titles and types come from Hevy's list, never from the browser.
    const known = new Map((await catalog.get(() => tokens.getAccessToken(c.var.user.id))).map((e) => [e.id, e]));
    const exercises: ChallengeExercise[] = [];
    for (const { templateId, sets, ...targets } of requested) {
      const exercise = known.get(templateId);
      if (!exercise) return c.json({ error: "One of the exercises isn't available" }, 400);
      if (exercises.some((e) => e.templateId === templateId)) {
        return c.json({ error: `${exercise.title} is listed twice` }, 400);
      }
      const problem = targetsProblem(exercise.type, targets);
      if (problem) return c.json({ error: `${exercise.title} ${problem}` }, 400);
      exercises.push({ templateId, title: exercise.title, type: exercise.type, sets, ...targets });
    }

    const created = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(challenges)
        .values({ ...fields, senderId: me, spec: { exercises } })
        .returning(summary);
      await tx.insert(invites).values({ challengeId: row!.id, forUserId: toUserId, ...newInviteToken() });
      if (toUserId) await notify(tx, row!.id, "invited");
      return row;
    });
    // Has nothing to deliver yet, but pending pushes go out with it.
    if (toUserId) await enqueueDelivery(toUserId);
    return c.json(created, 201);
  });

  return app;
}
