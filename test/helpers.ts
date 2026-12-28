import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createApp } from "../src/app.ts";
import { createSessions } from "../src/auth/session.ts";
import { createTokenStore } from "../src/auth/tokens.ts";
import { createTokenCipher } from "../src/crypto.ts";
import * as schema from "../src/db/schema.ts";
import { createHevyClient } from "../src/hevy/client.ts";
import { createHevyOAuth } from "../src/hevy/oauth.ts";

export async function setup() {
  const db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: "drizzle" });

  const hevyState = { tokenStatus: 200, expiresIn: 3600, tokenRequests: [] as Record<string, string>[], workoutStatus: 200 };
  const fakeFetch = (async (url: string, init: RequestInit) => {
    if (url === "https://hevy.com/api/token") {
      hevyState.tokenRequests.push(Object.fromEntries(init.body as URLSearchParams));
      const n = hevyState.tokenRequests.length;
      return Response.json(
        { access_token: `access-${n}`, refresh_token: `refresh-${n}`, expires_in: hevyState.expiresIn },
        { status: hevyState.tokenStatus },
      );
    }
    if (url === "https://api.hevyapp.com/v1/user/info") {
      return Response.json({ data: { id: "hevy-1", username: "sam", weight_unit: "kg", is_pro: false } });
    }
    if (url.startsWith("https://api.hevyapp.com/v1/workouts/")) {
      return Response.json({ id: url.split("/").pop(), exercises: [] }, { status: hevyState.workoutStatus });
    }
    throw new Error(`Unexpected request: ${url}`);
  }) as typeof fetch;

  const oauth = createHevyOAuth(
    { clientId: "client", clientSecret: "shh", redirectUri: "http://localhost:3000/auth/hevy/callback" },
    fakeFetch,
  );
  const cipher = createTokenCipher(Buffer.alloc(32, 7).toString("base64"));
  const tokens = createTokenStore(db, oauth, cipher);
  const hevy = createHevyClient(fakeFetch);
  const enqueued: string[] = [];
  const app = createApp({
    pingDb: async () => {},
    db,
    oauth,
    hevy,
    tokens,
    sessions: createSessions("x".repeat(32), false),
    webhookSecret: "shh",
    enqueueWorkoutEvent: async (id) => enqueued.push(id),
  });
  return { app, db, hevy, enqueued, tokens, cipher, hevyState };
}
