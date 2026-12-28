import { Hono } from "hono";
import { createAuthRoutes, type AuthDeps } from "./auth/routes.ts";
import { createWebhookRoutes, type WebhookDeps } from "./hevy/webhook.ts";

export type AppDeps = AuthDeps &
  WebhookDeps & { pingDb: () => Promise<unknown> };

export function createApp({ pingDb, ...deps }: AppDeps) {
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

  app.route("/", createAuthRoutes(deps));
  app.route("/", createWebhookRoutes(deps));

  return app;
}
