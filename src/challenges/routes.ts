import { desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { requireUser } from "../auth/requireUser.ts";
import type { Sessions } from "../auth/session.ts";
import type { TokenStore } from "../auth/tokens.ts";
import type { Db } from "../db/client.ts";
import { challenges } from "../db/schema.ts";
import type { ExerciseCatalog } from "./catalog.ts";
import { LIMITS, targetsProblem, type ChallengeExercise } from "./metrics.ts";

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
  dueInDays: whole(LIMITS.dueInDays),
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
  dueInDays: challenges.dueInDays,
  status: challenges.status,
  createdAt: challenges.createdAt,
};

export function createChallengeRoutes({ db, sessions, tokens, catalog }: ChallengeDeps) {
  const app = new Hono();
  const auth = requireUser(db, sessions);

  app.get("/api/exercises", auth, async (c) => {
    const exercises = await catalog.get(() => tokens.getAccessToken(c.var.user.id));
    c.header("Cache-Control", "private, max-age=3600");
    return c.json({ exercises });
  });

  app.get("/api/challenges", auth, async (c) => {
    const sent = await db
      .select(summary)
      .from(challenges)
      .where(eq(challenges.senderId, c.var.user.id))
      .orderBy(desc(challenges.createdAt));
    return c.json({ sent });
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

    const [created] = await db
      .insert(challenges)
      .values({ ...fields, senderId: c.var.user.id, spec: { exercises } })
      .returning(summary);
    return c.json(created, 201);
  });

  return app;
}
