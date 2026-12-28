import { Hono } from "hono";
import { createAuthRoutes, type AuthDeps } from "./auth/routes.ts";

export type AppDeps = AuthDeps & { pingDb: () => Promise<unknown> };

export function createApp({ pingDb, ...auth }: AppDeps) {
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

  app.route("/", createAuthRoutes(auth));

  return app;
}
