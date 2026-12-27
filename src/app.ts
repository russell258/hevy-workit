import { Hono } from "hono";

export type AppDeps = { pingDb: () => Promise<unknown> };

export function createApp({ pingDb }: AppDeps) {
  const app = new Hono();

  app.get("/health", async (c) => {
    try {
      await pingDb();
      return c.json({ status: "ok" });
    } catch (err) {
      console.error("Health check failed:", err instanceof Error ? err.message : err);
      return c.json({ status: "database unavailable" }, 503);
    }
  });

  return app;
}
