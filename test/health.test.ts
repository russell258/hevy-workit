import { expect, test, vi } from "vitest";
import { createApp } from "../src/app.ts";

test("health is 200 when the database answers", async () => {
  const res = await createApp({ pingDb: async () => {} }).request("/health");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ status: "ok" });
});

test("health is 503 without error details when the database is down", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const res = await createApp({ pingDb: () => Promise.reject(new Error("db-host refused")) }).request("/health");
  expect(res.status).toBe(503);
  expect(await res.text()).not.toContain("db-host");
});
