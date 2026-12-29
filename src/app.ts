import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { createAccountRoutes, type AccountDeps } from "./account/routes.ts";
import { createAuthRoutes, type AuthDeps } from "./auth/routes.ts";
import { ReconnectRequiredError } from "./auth/tokens.ts";
import { createChallengeRoutes, type ChallengeDeps } from "./challenges/routes.ts";
import { createInviteRoutes } from "./challenges/invites.ts";
import { createDeliveryRoutes, type DeliveryRouteDeps } from "./delivery/routes.ts";
import { createNotifyRoutes, type NotifyDeps } from "./notify/routes.ts";
import { HevyApiError } from "./hevy/client.ts";
import { createWebhookRoutes, type WebhookDeps } from "./hevy/webhook.ts";

export type AppDeps = AuthDeps &
  ChallengeDeps &
  DeliveryRouteDeps &
  NotifyDeps &
  AccountDeps &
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
  app.route("/", createChallengeRoutes(deps));
  app.route("/", createInviteRoutes(deps));
  app.route("/", createDeliveryRoutes(deps));
  app.route("/", createNotifyRoutes(deps));
  app.route("/", createAccountRoutes(deps));
  app.route("/", createWebhookRoutes(deps));

  app.onError((err, c) => {
    if (err instanceof HTTPException) return err.getResponse();
    if (err instanceof ReconnectRequiredError || (err instanceof HevyApiError && err.status === 401)) {
      return c.json({ error: "Please connect Hevy again" }, 401);
    }
    console.error("Request failed:", c.req.method, c.req.path, err);
    return err instanceof HevyApiError
      ? c.json({ error: "Hevy isn't responding right now. Please try again." }, 502)
      : c.json({ error: "Something went wrong" }, 500);
  });

  return app;
}
