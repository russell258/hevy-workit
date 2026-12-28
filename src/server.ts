import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { createSessions } from "./auth/session.ts";
import { createTokenStore } from "./auth/tokens.ts";
import { requireEnv } from "./config.ts";
import { createTokenCipher } from "./crypto.ts";
import { createDb } from "./db/client.ts";
import { createHevyClient } from "./hevy/client.ts";
import { createHevyOAuth } from "./hevy/oauth.ts";

const { db, pool } = createDb(requireEnv("DATABASE_URL"));
const oauth = createHevyOAuth({
  clientId: requireEnv("HEVY_CLIENT_ID"),
  clientSecret: requireEnv("HEVY_CLIENT_SECRET"),
  redirectUri: requireEnv("HEVY_REDIRECT_URI"),
});
const app = createApp({
  pingDb: () => pool.query("select 1"),
  db,
  oauth,
  hevy: createHevyClient(),
  tokens: createTokenStore(db, oauth, createTokenCipher(requireEnv("ENCRYPTION_KEY"))),
  sessions: createSessions(requireEnv("SESSION_SECRET"), requireEnv("APP_BASE_URL").startsWith("https://")),
});

const server = serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 3000) }, ({ port }) =>
  console.log(`Listening on port ${port}`),
);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    server.close(() => void pool.end());
  });
}
