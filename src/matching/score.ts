import type { ChallengeExercise, ChallengeResult, ChallengeSpec, LoggedSet, Outcome } from "../challenges/metrics.ts";
import type { HevySet, HevyWorkout } from "../hevy/client.ts";

// Allow for rounding between kg and lb, and km and miles.
const WEIGHT_SLACK_KG = 0.25;
const DISTANCE_SLACK = 0.99;

const toLogged = (set: HevySet): LoggedSet => ({
  ...(set.reps !== null && { reps: set.reps }),
  ...(set.weight_kg !== null && { weightKg: set.weight_kg }),
  ...(set.distance_meters !== null && { distanceMeters: set.distance_meters }),
  ...(set.duration_seconds !== null && { durationSeconds: set.duration_seconds }),
});

function meets(target: ChallengeExercise, set: LoggedSet): boolean {
  const { reps = 0, weightKg = 0, distanceMeters = 0, durationSeconds } = set;
  if (target.reps !== undefined && reps < target.reps) return false;
  if (target.distanceMeters !== undefined && distanceMeters < target.distanceMeters * DISTANCE_SLACK) return false;
  if (target.weightKg !== undefined) {
    // For assisted exercises the weight is help, so less is better.
    const enough =
      target.type === "bodyweight_assisted"
        ? weightKg <= target.weightKg + WEIGHT_SLACK_KG
        : weightKg >= target.weightKg - WEIGHT_SLACK_KG;
    if (!enough) return false;
  }
  if (target.durationSeconds !== undefined) {
    if (durationSeconds === undefined) return false;
    // With a distance the time is a limit ("5 km in 25 min"); on its own it's a minimum ("plank for 1 min").
    const limit = target.distanceMeters !== undefined;
    if (limit ? durationSeconds > target.durationSeconds : durationSeconds < target.durationSeconds) return false;
  }
  return true;
}

export type Score = { status: "completed" | "partial"; result: ChallengeResult };

/** Returns null when the workout contains none of the challenge's exercises. */
export function scoreWorkout(spec: ChallengeSpec, workout: Pick<HevyWorkout, "exercises">): Score | null {
  const exercises = spec.exercises.map((target) => {
    const sets = workout.exercises
      .filter((e) => e.exercise_template_id === target.templateId)
      .flatMap((e) => e.sets)
      .filter((s) => s.type !== "warmup")
      .map(toLogged);
    const hits = sets.filter((s) => meets(target, s)).length;
    const outcome: Outcome = hits >= target.sets ? "hit" : sets.length > 0 ? "partly" : "missed";
    return { templateId: target.templateId, outcome, sets };
  });
  if (exercises.every((e) => e.outcome === "missed")) return null;
  return { status: exercises.every((e) => e.outcome === "hit") ? "completed" : "partial", result: { exercises } };
}
