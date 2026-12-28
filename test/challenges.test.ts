import { beforeEach, expect, test } from "vitest";
import { formatTargets, toKg } from "../src/challenges/format.ts";
import type { ChallengeExercise } from "../src/challenges/metrics.ts";
import { setup } from "./helpers.ts";

let ctx: Awaited<ReturnType<typeof setup>>;
let cookie: string;

async function login() {
  const start = await ctx.app.request("/auth/hevy/start");
  const state = new URL(start.headers.get("location")!).searchParams.get("state");
  const res = await ctx.app.request(`/auth/hevy/callback?code=x&state=${state}`, {
    headers: { cookie: start.headers.getSetCookie()[0]!.split(";")[0]! },
  });
  return res.headers.getSetCookie().find((c) => c.startsWith("session="))!.split(";")[0]!;
}

beforeEach(async () => {
  ctx = await setup();
  cookie = await login();
});

const get = (path: string) => ctx.app.request(path, { headers: { cookie } });
const bench = { templateId: "BENCH", sets: 3, reps: 10, weightKg: 80 };
const create = (over = {}) =>
  ctx.app.request("/api/challenges", {
    method: "POST",
    headers: { cookie, "Content-Type": "application/json" },
    body: JSON.stringify({ title: "Leg Day", dueInMinutes: 90, exercises: [bench], ...over }),
  });

test("the exercise list has every page, without custom or unsupported ones, and is cached", async () => {
  const { exercises } = await (await get("/api/exercises")).json();
  expect(exercises.map((e: { id: string }) => e.id)).toEqual(["BENCH", "RUN"]);
  await get("/api/exercises");
  expect(ctx.hevyState.catalogRequests).toBe(2);
});

test("a challenge is saved with Hevy's exercise title and listed for its sender", async () => {
  const res = await create({ title: "  Leg Day " });
  expect(res.status).toBe(201);
  const { sent } = await (await get("/api/challenges")).json();
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({
    title: "Leg Day",
    status: "pending",
    spec: { exercises: [{ ...bench, title: "Bench Press", type: "weight_reps" }] },
  });
});

test("invalid challenges are rejected and not saved", async () => {
  const bad = [
    { title: " " },
    { title: "x".repeat(61) },
    { dueInMinutes: 0 },
    { dueInMinutes: 1.5 },
    { dueInMinutes: 31 * 1440 },
    { exercises: [] },
    { exercises: [{ ...bench, templateId: "MINE" }] },
    { exercises: [bench, bench] },
    { exercises: [{ templateId: "BENCH", sets: 3 }] },
    { exercises: [{ ...bench, durationSeconds: 5 }] },
    { exercises: [{ ...bench, weightKg: -1 }] },
    { exercises: [{ templateId: "RUN", sets: 1 }] },
  ];
  for (const over of bad) expect([over, (await create(over)).status]).toEqual([over, 400]);
  expect((await (await get("/api/challenges")).json()).sent).toEqual([]);
});

test("the API needs a session", async () => {
  cookie = "";
  for (const res of [await get("/api/exercises"), await get("/api/challenges"), await create()]) {
    expect(res.status).toBe(401);
  }
});

test("targets read naturally and pounds survive the round trip", () => {
  const ex = (over: Partial<ChallengeExercise>) => ({ templateId: "x", title: "x", type: "weight_reps", sets: 3, ...over }) as ChallengeExercise;
  expect(formatTargets(ex({ reps: 10, weightKg: 82.5 }), "kg")).toBe("3 × 10 @ 82.5 kg");
  expect(formatTargets(ex({ reps: 10, weightKg: toKg(185, "lbs") }), "lbs")).toBe("3 × 10 @ 185 lb");
  expect(formatTargets(ex({ type: "distance_duration", sets: 1, distanceMeters: 5000, durationSeconds: 1530 }), "kg")).toBe("1 × 5 km in 25 min 30 s");
  expect(formatTargets(ex({ type: "bodyweight_assisted", reps: 5, weightKg: 20 }), "kg")).toBe("3 × 5, max 20 kg assist");
});
