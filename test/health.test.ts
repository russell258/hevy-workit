import { Hono } from "hono";
import { expect, test, vi } from "vitest";
import { createApp, type AppDeps } from "../src/app.ts";

const appWith = (pingDb: AppDeps["pingDb"]): Hono => createApp({ pingDb } as AppDeps);

test("health is 200 when the database answers", async () => {
  const res = await appWith(async () => {}).request("/health");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ status: "ok" });
});

test("health is 503 without error details when the database is down", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const res = await appWith(() => Promise.reject(new Error("db-host refused"))).request("/health");
  expect(res.status).toBe(503);
  expect(await res.text()).not.toContain("db-host");
});
