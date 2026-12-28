import { createHmac } from "node:crypto";
import { beforeEach, expect, test } from "vitest";
import { users, webhookEvents } from "../src/db/schema.ts";
import { processWorkoutEvent } from "../src/hevy/processWorkoutEvent.ts";
import { setup } from "./helpers.ts";

let ctx: Awaited<ReturnType<typeof setup>>;
beforeEach(async () => {
  ctx = await setup();
  await ctx.tokens.saveLogin(
    { id: "hevy-1", username: "sam", weightUnit: "kg", isPro: false },
    { accessToken: "a", refreshToken: "r", expiresAt: new Date(Date.now() + 3_600_000) },
  );
});

const sign = (body: string, secret = "shh") => `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
const event = (over = {}) => JSON.stringify({ type: "workout.created", workoutId: "w1", userId: "hevy-1", ...over });
const deliver = (body: string, signature: string | undefined = sign(body)) =>
  ctx.app.request("/webhooks/hevy", {
    method: "POST",
    body,
    headers: signature ? { "Hevy-Signature": signature } : {},
  });
const rows = () => ctx.db.select().from(webhookEvents);

test("a signed event is stored and queued", async () => {
  expect((await deliver(event())).status).toBe(200);
  const [row] = await rows();
  expect(row).toMatchObject({ workoutId: "w1", processedAt: null });
  expect(ctx.enqueued).toEqual([row!.id]);
});

test("bad signatures are rejected and nothing is stored", async () => {
  const body = event();
  const bad = ["", "sha256=", "sha256=zz", sign(body).slice(7), sign(body, "other"), sign(body + " ")];
  for (const signature of bad) expect((await deliver(body, signature)).status).toBe(401);
  expect(await rows()).toHaveLength(0);
  expect(ctx.enqueued).toHaveLength(0);
});

test("redeliveries keep one row and stop being queued once processed", async () => {
  await Promise.all([deliver(event()), deliver(event())]);
  const [row, ...rest] = await rows();
  expect(rest).toHaveLength(0);
  expect(new Set(ctx.enqueued)).toEqual(new Set([row!.id]));

  await processWorkoutEvent(ctx, row!.id);
  const before = ctx.enqueued.length;
  expect((await deliver(event())).status).toBe(200);
  expect(ctx.enqueued).toHaveLength(before);
});

test("signed events we can't use get a 200 and are dropped", async () => {
  for (const body of [event({ type: "other" }), event({ userId: "stranger" }), event({ workoutId: 5 }), "null", "{"]) {
    expect((await deliver(body)).status).toBe(200);
  }
  expect(await rows()).toHaveLength(0);
});

test("an oversized body is refused", async () => {
  expect((await deliver("x".repeat(70_000))).status).toBe(413);
});

test("a temporary Hevy failure is retried and then clears", async () => {
  await deliver(event());
  const id = ctx.enqueued[0]!;
  ctx.hevyState.workoutStatus = 503;
  await expect(processWorkoutEvent(ctx, id)).rejects.toThrow("HTTP 503");
  expect((await rows())[0]).toMatchObject({ processedAt: null, error: expect.stringContaining("503") });

  ctx.hevyState.workoutStatus = 200;
  await processWorkoutEvent(ctx, id);
  expect((await rows())[0]).toMatchObject({ processedAt: expect.any(Date), error: null });
});

test("lost access is recorded without retrying", async () => {
  await deliver(event());
  ctx.hevyState.workoutStatus = 401;
  await processWorkoutEvent(ctx, ctx.enqueued[0]!);
  expect((await rows())[0]).toMatchObject({ processedAt: expect.any(Date), error: expect.stringContaining("401") });
});

test("a job for a deleted user does nothing", async () => {
  await deliver(event());
  await ctx.db.delete(users);
  await expect(processWorkoutEvent(ctx, ctx.enqueued[0]!)).resolves.toBeUndefined();
});
