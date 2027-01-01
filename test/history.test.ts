import { expect, test } from "vitest";
import { isCurrent, newestFirst } from "../web/history.ts";

const now = Date.parse("2027-01-10T12:00:00Z");
const hoursAgo = (h: number) => new Date(now - h * 60 * 60 * 1000).toISOString();
const challenge = (status: string, over = {}) => ({ status, createdAt: hoursAgo(100), dueAt: null, completedAt: null, ...over });

test("open challenges stay on the main list however old they are", () => {
  for (const status of ["pending", "queued", "active"]) expect(isCurrent(challenge(status), now)).toBe(true);
});

test("results and missed challenges move to history after a day", () => {
  for (const status of ["completed", "partial"]) {
    expect(isCurrent(challenge(status, { completedAt: hoursAgo(23) }), now)).toBe(true);
    expect(isCurrent(challenge(status, { completedAt: hoursAgo(25) }), now)).toBe(false);
  }
  expect(isCurrent(challenge("missed", { dueAt: hoursAgo(23) }), now)).toBe(true);
  expect(isCurrent(challenge("missed", { dueAt: hoursAgo(25) }), now)).toBe(false);
});

test("declined, cancelled and no longer shared challenges go straight to history", () => {
  expect(isCurrent(challenge("declined", { dueAt: hoursAgo(-5) }), now)).toBe(false);
  for (const status of ["cancelled", "hidden"]) expect(isCurrent(challenge(status), now)).toBe(false);
});

test("history starts with what ended last", () => {
  const old = challenge("completed", { completedAt: hoursAgo(50) });
  const recent = challenge("missed", { dueAt: hoursAgo(30) });
  const declined = challenge("declined", { createdAt: hoursAgo(40) });
  expect([old, recent, declined].sort(newestFirst)).toEqual([recent, declined, old]);
});
