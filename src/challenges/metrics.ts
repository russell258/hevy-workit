// Shared by the server and the web app.
export type Metric = "reps" | "weightKg" | "durationSeconds" | "distanceMeters";

type Rule = { metrics: Metric[]; required: Metric[]; atLeastOne?: boolean };

/** Exercise types we support. Stair machines (floors/steps) use a custom metric and are left out. */
export const EXERCISE_TYPES = {
  weight_reps: { metrics: ["reps", "weightKg"], required: ["reps"] },
  bodyweight_weighted: { metrics: ["reps", "weightKg"], required: ["reps"] },
  bodyweight_assisted: { metrics: ["reps", "weightKg"], required: ["reps"] },
  reps_only: { metrics: ["reps"], required: ["reps"] },
  duration: { metrics: ["durationSeconds"], required: ["durationSeconds"] },
  distance_duration: { metrics: ["distanceMeters", "durationSeconds"], required: [], atLeastOne: true },
  short_distance_weight: { metrics: ["distanceMeters", "weightKg"], required: ["distanceMeters"] },
} satisfies Record<string, Rule>;

export type ExerciseType = keyof typeof EXERCISE_TYPES;

export const isExerciseType = (type: string): type is ExerciseType => Object.hasOwn(EXERCISE_TYPES, type);

export type Targets = { sets: number } & Partial<Record<Metric, number>>;

export type ChallengeExercise = Targets & { templateId: string; title: string; type: ExerciseType };

export type Sharing = "none" | "summary" | "detailed";

export type Friend = { id: string; username: string };

export type ChallengeSpec = { exercises: ChallengeExercise[] };

export type Outcome = "hit" | "partly" | "missed";

export type LoggedSet = Partial<Record<Metric, number>>;

/** `sets` holds the recipient's real numbers. Senders only get it when the recipient shares details. */
export type ExerciseResult = { templateId: string; outcome: Outcome; sets?: LoggedSet[] };

export type ChallengeResult = { exercises: ExerciseResult[] };

export type Exercise = {
  id: string;
  title: string;
  type: ExerciseType;
  muscle: string;
  equipment: string;
  thumbnailUrl: string | null;
};

export const LIMITS = {
  title: 60,
  message: 280,
  exercises: 10,
  dueInMinutes: 31 * 24 * 60 - 1,
  sets: 20,
  reps: 1000,
  weightKg: 1000,
  durationSeconds: 24 * 60 * 60,
  distanceMeters: 200_000,
};

export function targetsProblem(type: ExerciseType, targets: Partial<Record<Metric, number | undefined>>): string | null {
  const rule: Rule = EXERCISE_TYPES[type];
  const given = (Object.keys(targets) as Metric[]).filter((m) => targets[m] !== undefined);
  if (given.some((m) => !rule.metrics.includes(m))) return "has a target that doesn't fit this exercise";
  if (rule.required.some((m) => !given.includes(m)) || (rule.atLeastOne && given.length === 0)) {
    return "is missing a target";
  }
  return null;
}
