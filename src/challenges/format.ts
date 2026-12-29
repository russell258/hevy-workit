import type { ChallengeExercise, LoggedSet } from "./metrics.ts";

const KG_PER_LB = 0.45359237;

export const usesPounds = (units: string) => units.startsWith("lb");

const trim = (n: number, digits: number) => String(Number(n.toFixed(digits)));

export const toKg = (value: number, units: string) =>
  Number((usesPounds(units) ? value * KG_PER_LB : value).toFixed(3));

export const formatWeight = (kg: number, units: string) =>
  usesPounds(units) ? `${trim(kg / KG_PER_LB, 1)} lb` : `${trim(kg, 2)} kg`;

export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [h && `${h} h`, m && `${m} min`, s && `${s} s`].filter(Boolean).join(" ");
}

export function formatTimeLimit(minutes: number): string {
  const d = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  const m = minutes % 60;
  return [d && `${d} ${d === 1 ? "day" : "days"}`, h && `${h} h`, m && `${m} min`].filter(Boolean).join(" ");
}

/** e.g. "Sun 28 Dec 15:30". Without a known time zone it says UTC. */
export function formatDue(due: Date, timeZone: string | null): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: timeZone ?? "UTC",
  }).formatToParts(due);
  const part = (type: string) => parts.find((p) => p.type === type)?.value;
  const text = `${part("weekday")} ${part("day")} ${part("month")} ${part("hour")}:${part("minute")}`;
  return timeZone ? text : `${text} UTC`;
}

const formatDistance = (meters: number) => (meters >= 1000 ? `${trim(meters / 1000, 2)} km` : `${trim(meters, 0)} m`);

export function formatTargets(exercise: ChallengeExercise, units: string): string {
  const { sets, reps, weightKg, durationSeconds, distanceMeters, type } = exercise;
  const effort = [
    reps !== undefined && String(reps),
    distanceMeters !== undefined && formatDistance(distanceMeters),
    durationSeconds !== undefined && formatDuration(durationSeconds),
  ]
    .filter(Boolean)
    .join(" in ");
  const weight = weightKg === undefined ? "" : formatWeight(weightKg, units);
  const load =
    weight &&
    (type === "bodyweight_weighted" ? ` + ${weight}` : type === "bodyweight_assisted" ? `, max ${weight} assist` : ` @ ${weight}`);
  return `${sets} × ${effort}${load}`;
}

/** e.g. "10 @ 80 kg". */
export function formatSet({ reps, weightKg, distanceMeters, durationSeconds }: LoggedSet, units: string): string {
  const effort = [
    reps !== undefined && String(reps),
    distanceMeters !== undefined && formatDistance(distanceMeters),
    durationSeconds !== undefined && formatDuration(durationSeconds),
  ]
    .filter(Boolean)
    .join(" in ");
  return [effort, weightKg !== undefined && formatWeight(weightKg, units)].filter(Boolean).join(" @ ");
}
