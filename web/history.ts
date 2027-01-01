type Dated = { status: string; createdAt: string; dueAt: string | null; completedAt: string | null };

const RECENT_MS = 24 * 60 * 60 * 1000;

/** Only known for results and missed challenges. Nothing records when one was declined. */
const endedAt = (c: Dated) => c.completedAt ?? (c.status === "missed" ? c.dueAt : null);

/** Open challenges, and new results for a day so nobody misses them. */
export function isCurrent(c: Dated, now = Date.now()): boolean {
  if (["pending", "queued", "active"].includes(c.status)) return true;
  const ended = endedAt(c);
  return ended !== null && now - Date.parse(ended) < RECENT_MS;
}

const sortTime = (c: Dated) => Date.parse(endedAt(c) ?? c.createdAt);
export const newestFirst = (a: Dated, b: Dated) => sortTime(b) - sortTime(a);
