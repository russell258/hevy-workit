import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { requireEnv } from "./config.ts";
import { createDb } from "./db/client.ts";

const { pool } = createDb(requireEnv("DATABASE_URL"));
const app = createApp({ pingDb: () => pool.query("select 1") });

const server = serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 3000) }, ({ port }) =>
  console.log(`Listening on port ${port}`),
);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    server.close(() => void pool.end());
  });
}
