import { useState } from "react";

/**
 * How far someone got in the first-time guide. Most steps follow from their challenges; this only
 * remembers what those can't tell. Kept per account on this device.
 * in_hevy: knows where to find it. later: put off making one. making, sending: their first challenge.
 */
export type TourStage = "in_hevy" | "later" | "making" | "sending" | "done";

export function useTour(userId: string | undefined) {
  const key = `tour-${userId}`;
  const [stage, setStage] = useState(() => localStorage.getItem(key) as TourStage | null);
  const set = (next: TourStage) => {
    localStorage.setItem(key, next);
    setStage(next);
  };
  return [stage, set] as const;
}
