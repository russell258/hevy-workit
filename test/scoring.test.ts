import { expect, test } from "vitest";
import type { ChallengeExercise } from "../src/challenges/metrics.ts";
import type { HevySet } from "../src/hevy/client.ts";
import { scoreWorkout } from "../src/matching/score.ts";

const set = (over: Partial<HevySet>): HevySet => ({
  type: "normal", weight_kg: null, reps: null, distance_meters: null, duration_seconds: null, ...over,
});
const outcome = (target: Partial<ChallengeExercise>, ...sets: Partial<HevySet>[]) => {
  const exercise = { templateId: "X", title: "X", type: "weight_reps", sets: 1, ...target } as ChallengeExercise;
  const workout = { exercises: [{ exercise_template_id: "X", title: "X", sets: sets.map(set) }] };
  return scoreWorkout({ exercises: [exercise] }, workout)?.result.exercises[0]!.outcome ?? null;
};

test("reps and weight must be reached in enough sets", () => {
  const target = { sets: 2, reps: 10, weightKg: 80 };
  const good = { reps: 10, weight_kg: 80 };
  expect(outcome(target, good, { reps: 12, weight_kg: 90 })).toBe("hit");
  expect(outcome(target, good)).toBe("partly");
  expect(outcome(target, good, { reps: 9, weight_kg: 80 })).toBe("partly");
  expect(outcome(target, { reps: 10, weight_kg: 60 }, { reps: 10, weight_kg: 60 })).toBe("partly");
  expect(outcome(target, good, { ...good, type: "warmup" })).toBe("partly");
});

test("rounding between units doesn't cost a hit", () => {
  expect(outcome({ reps: 5, weightKg: 80 }, { reps: 5, weight_kg: 176 * 0.45359237 })).toBe("hit");
  expect(outcome({ reps: 5, weightKg: 80 }, { reps: 5, weight_kg: 79 })).toBe("partly");
  expect(outcome({ type: "distance_duration", distanceMeters: 5000 }, { distance_meters: 4989 })).toBe("hit");
});

test("less assistance is better", () => {
  const target = { type: "bodyweight_assisted", reps: 5, weightKg: 20 } as const;
  expect(outcome(target, { reps: 5, weight_kg: 10 })).toBe("hit");
  expect(outcome(target, { reps: 5, weight_kg: null })).toBe("hit");
  expect(outcome(target, { reps: 5, weight_kg: 30 })).toBe("partly");
});

test("time is a minimum on its own and a limit with a distance", () => {
  expect(outcome({ type: "duration", durationSeconds: 60 }, { duration_seconds: 75 })).toBe("hit");
  expect(outcome({ type: "duration", durationSeconds: 60 }, { duration_seconds: 45 })).toBe("partly");
  const run = { type: "distance_duration", distanceMeters: 5000, durationSeconds: 1500 } as const;
  expect(outcome(run, { distance_meters: 5000, duration_seconds: 1400 })).toBe("hit");
  expect(outcome(run, { distance_meters: 5000, duration_seconds: 1600 })).toBe("partly");
  expect(outcome(run, { distance_meters: 5000 })).toBe("partly");
});

test("a workout with none of the exercises doesn't count", () => {
  expect(outcome({ reps: 5 })).toBeNull();
});
