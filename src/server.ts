import { join } from "node:path";
import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { dailyUpkeep } from "./account/upkeep.ts";
import { createSessions } from "./auth/session.ts";
import { createTokenStore } from "./auth/tokens.ts";
import { createExerciseCatalog } from "./challenges/catalog.ts";
import { giveStarter } from "./challenges/starter.ts";
import { requireEnv } from "./config.ts";
import { createTokenCipher } from "./crypto.ts";
import { createDb } from "./db/client.ts";
import { runMigrations } from "./db/migrate.ts";
import { deliverNext, sweep } from "./delivery/deliver.ts";
import { createHevyClient } from "./hevy/client.ts";
import { createHevyOAuth } from "./hevy/oauth.ts";
import { processWorkoutEvent } from "./hevy/processWorkoutEvent.ts";
import { loadPushKeys, pushPending } from "./notify/push.ts";
import { startQueue } from "./queue.ts";
import { serveWebApp } from "./web.ts";

const databaseUrl = requireEnv("DATABASE_URL");
const clientSecret = requireEnv("HEVY_CLIENT_SECRET");
const { db, pool } = createDb(databaseUrl);
const oauth = createHevyOAuth({
  clientId: requireEnv("HEVY_CLIENT_ID"),
  clientSecret,
  redirectUri: requireEnv("HEVY_REDIRECT_URI"),
});
const hevy = createHevyClient();
const cipher = createTokenCipher(requireEnv("ENCRYPTION_KEY"));
const tokens = createTokenStore(db, oauth, cipher);
const baseUrl = requireEnv("APP_BASE_URL");
const sessions = createSessions(requireEnv("SESSION_SECRET"), baseUrl.startsWith("https://"));

await runMigrations(db);
const pushKeys = await loadPushKeys(db, cipher);
// Push services require an https contact address, also when running locally.
const push = () => pushPending(db, pushKeys, baseUrl.replace(/^http:/, "https:"));

const queue = await startQueue(databaseUrl);
await queue.onWorkoutEvent((eventId) =>
  processWorkoutEvent({ db, tokens, hevy, enqueueDelivery: queue.enqueueDelivery }, eventId),
);
// Accepting, declining and finishing all queue a delivery, so pushing here covers them too.
await queue.onDelivery((userId) => deliverNext({ db, tokens, hevy }, userId).finally(push));
await queue.onSweep(async () => {
  const behind = await sweep(db);
  await push();
  return behind;
});

await queue.onDaily(() => dailyUpkeep({ db, tokens, hevy, enqueueDelivery: queue.enqueueDelivery }));

const catalog = createExerciseCatalog(hevy);
const app = createApp({
  pingDb: () => pool.query("select 1"),
  db,
  oauth,
  hevy,
  tokens,
  sessions,
  catalog,
  giveStarter: (userId) => giveStarter(db, userId, () => catalog.get(() => tokens.getAccessToken(userId))),
  pushPublicKey: pushKeys.publicKey,
  webhookSecret: clientSecret,
  enqueueDelivery: queue.enqueueDelivery,
  enqueueWorkoutEvent: queue.enqueueWorkoutEvent,
});

serveWebApp(app, join(import.meta.dirname, "../dist/web"));

const server = serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 3000) }, ({ port }) =>
  console.log(`Listening on port ${port}`),
);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    server.close(async () => {
      await queue.stop();
      await pool.end();
    });
  });
}
