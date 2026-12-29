import { eq } from "drizzle-orm";
import { formatDue, formatTargets, formatTimeLimit } from "../challenges/format.ts";
import type { ChallengeSpec } from "../challenges/metrics.ts";
import type { Db } from "../db/client.ts";
import { users } from "../db/schema.ts";
import { HevyApiError, type HevyClient, type HevyRoutineInput } from "../hevy/client.ts";

export const FOLDER_TITLE = "🎯 Challenges";
export const FREE_ROUTINE_LIMIT = 4;
const REST_SECONDS = 90;
export const IDLE_TITLE = "🎯 No active challenge";
export const IDLE_NOTES = "Your next challenge will appear here.";

export type SlotHevy = Pick<
  HevyClient,
  "routineExists" | "createRoutine" | "updateRoutine" | "findOrCreateFolder" | "countRoutines" | "getUserInfo"
>;

type User = typeof users.$inferSelect;
type Loadable = { title: string; message: string; spec: ChallengeSpec; dueInMinutes: number };

const toRoutine = (title: string, notes: string, spec: ChallengeSpec): HevyRoutineInput => ({
  title,
  notes,
  exercises: spec.exercises.map((e) => ({
    exercise_template_id: e.templateId,
    superset_id: null,
    rest_seconds: REST_SECONDS,
    notes: null,
    sets: Array.from({ length: e.sets }, () => ({
      type: "normal",
      weight_kg: e.weightKg ?? null,
      reps: e.reps ?? null,
      distance_meters: e.distanceMeters ?? null,
      duration_seconds: e.durationSeconds ?? null,
      custom_metric: null,
    })),
  })),
});

export function challengeRoutine(
  challenge: Loadable,
  sender: string,
  dueAt: Date,
  recipient: Pick<User, "units" | "timeZone">,
): HevyRoutineInput {
  const targets = challenge.spec.exercises.map((e) => `${e.title}: ${formatTargets(e, recipient.units)}`);
  const notes = [
    challenge.message,
    targets.join("\n"),
    `From ${sender}. You have ${formatTimeLimit(challenge.dueInMinutes)}.`,
  ];
  return toRoutine(
    `🎯 ${sender}: ${challenge.title} · due ${formatDue(dueAt, recipient.timeZone)}`,
    notes.filter(Boolean).join("\n\n"),
    challenge.spec,
  );
}

const ANY_BUILT_IN_EXERCISE = "D04AC939"; // Squat (Barbell)

/** For when nothing of the old challenge may stay behind. */
export const blankRoutine = (title: string, notes: string): HevyRoutineInput => ({
  title,
  notes,
  exercises: [
    {
      exercise_template_id: ANY_BUILT_IN_EXERCISE,
      superset_id: null,
      rest_seconds: REST_SECONDS,
      notes: null,
      sets: [
        { type: "normal", weight_kg: null, reps: null, distance_meters: null, duration_seconds: null, custom_metric: null },
      ],
    },
  ],
});

/** Hevy rejects a routine without exercises, so an idle slot keeps the last ones under a title that says so. */
export const idleRoutine = (challenge: Loadable & { status: string }): HevyRoutineInput =>
  toRoutine(
    challenge.status === "completed" || challenge.status === "partial"
      ? `✅ Done · ${challenge.title}`
      : IDLE_TITLE,
    IDLE_NOTES,
    challenge.spec,
  );

export async function looksFull(hevy: Pick<HevyClient, "countRoutines" | "getUserInfo">, accessToken: string) {
  if ((await hevy.countRoutines(accessToken)) < FREE_ROUTINE_LIMIT) return false;
  return !(await hevy.getUserInfo(accessToken)).isPro;
}

/** Puts the routine in the user's slot. Returns false when a free account has no room for one. */
export async function writeSlot(
  { db, hevy }: { db: Db; hevy: SlotHevy },
  accessToken: string,
  user: User,
  routine: HevyRoutineInput,
): Promise<boolean> {
  if (user.slotRoutineId && (await hevy.routineExists(accessToken, user.slotRoutineId))) {
    await hevy.updateRoutine(accessToken, user.slotRoutineId, routine);
    return true;
  }
  // The count can include routines that Hevy doesn't charge for, so only Hevy's 403 is final.
  // Until then, don't leave an empty folder behind in an account that looks full.
  const folderId = (await looksFull(hevy, accessToken))
    ? null
    : await hevy.findOrCreateFolder(accessToken, FOLDER_TITLE);
  let slotRoutineId: string | null = null;
  try {
    slotRoutineId = await hevy.createRoutine(accessToken, folderId, routine);
  } catch (err) {
    if (!(err instanceof HevyApiError && err.code === "routine-limit-exceeded")) throw err;
  }
  await db
    .update(users)
    .set({ slotRoutineId, slotFolderId: folderId === null ? null : String(folderId) })
    .where(eq(users.id, user.id));
  return slotRoutineId !== null;
}
