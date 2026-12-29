import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { requireUser } from "../auth/requireUser.ts";
import type { Sessions } from "../auth/session.ts";
import type { TokenStore } from "../auth/tokens.ts";
import type { Db } from "../db/client.ts";
import { challenges, invites, pairs, users } from "../db/schema.ts";
import { newInviteToken } from "./invites.ts";
import { queueOrder } from "../delivery/deliver.ts";
import type { ExerciseCatalog } from "./catalog.ts";
import { LIMITS, targetsProblem, type ChallengeExercise, type ChallengeResult } from "./metrics.ts";

export type ChallengeDeps = {
  db: Db;
  sessions: Sessions;
  tokens: Pick<TokenStore, "getAccessToken">;
  catalog: ExerciseCatalog;
};

const whole = (max: number) => z.number().int().min(1).max(max);

const createSchema = z.object({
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

export function createChallengeRoutes({ db, sessions, tokens, catalog }: ChallengeDeps) {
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
    const [sentRows, received, [account]] = await Promise.all([
      db
        .select({
          ...summary,
          ...progress,
          recipient: users.username,
          deliveryError: users.deliveryError,
          sharing: pairs.sharingEnabled,
          shareLevel: pairs.shareLevel,
          invite: { token: invites.token, expiresAt: invites.expiresAt },
        })
        .from(challenges)
        .leftJoin(invites, eq(invites.challengeId, challenges.id))
        .leftJoin(pairs, eq(pairs.id, challenges.pairId))
        .leftJoin(users, eq(users.id, pairs.recipientId))
        .leftJoin(waiting, eq(waiting.id, challenges.id))
        .where(eq(challenges.senderId, me))
        .orderBy(desc(challenges.createdAt)),
      db
        .select({ ...summary, ...progress, sender: users.username })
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
    ]);
    // After "stop sharing" the sender learns nothing more about how it's going.
    const sent = sentRows.map(({ sharing, shareLevel, deliveryError, ...row }) =>
      sharing === false
        ? { ...row, status: "hidden", needsSlot: false, dueAt: null, place: null, completedAt: null, result: null }
        : { ...row, needsSlot: row.place === 1 && deliveryError === "full", result: shareLevel === "detailed" ? row.result : outcomesOnly(row.result) },
    );
    return c.json({ sent, received, deliveryError: account!.deliveryError });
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

  app.post("/api/challenges", auth, bodyLimit({ maxSize: 32 * 1024 }), async (c) => {
    const parsed = createSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      const issue = parsed.error.issues[0]!;
      return c.json({ error: `${issue.path.join(".") || "request"}: ${issue.message}` }, 400);
    }
    const { exercises: requested, ...fields } = parsed.data;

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
        .values({ ...fields, senderId: c.var.user.id, spec: { exercises } })
        .returning(summary);
      await tx.insert(invites).values({ challengeId: row!.id, ...newInviteToken() });
      return row;
    });
    return c.json(created, 201);
  });

  return app;
}
