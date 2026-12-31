import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createApp } from "../src/app.ts";
import { createSessions } from "../src/auth/session.ts";
import { createTokenStore } from "../src/auth/tokens.ts";
import { createExerciseCatalog } from "../src/challenges/catalog.ts";
import { createTokenCipher } from "../src/crypto.ts";
import type { Db } from "../src/db/client.ts";
import * as schema from "../src/db/schema.ts";
import { createHevyClient } from "../src/hevy/client.ts";
import { createHevyOAuth } from "../src/hevy/oauth.ts";

// Migrating is slow, so each test file does it once and every test starts from a copy.
const migrated = (async () => {
  const pg = new PGlite();
  await migrate(drizzle(pg), { migrationsFolder: "drizzle" });
  return pg.dumpDataDir("none");
})();

type Options = { giveStarter?: (db: Db, userId: string) => Promise<void> };

/** Starter challenges are off unless a test asks for them. */
export async function setup({ giveStarter }: Options = {}) {
  const db = drizzle(new PGlite({ loadDataDir: await migrated }), { schema });

  const hevyState = { tokenStatus: 200, expiresIn: 3600, tokenRequests: [] as Record<string, string>[], workoutStatus: 200, catalogRequests: 0, username: "sam",
    routines: new Map<string, any>(),
    folders: [] as { id: number; title: string }[],
    workout: null as any,
    routineStatus: 200,
    routineLimit: 4,
  };
  const routinesApi = (path: string, method: string, body: any): Response => {
    if (hevyState.routineStatus !== 200) return Response.json({ error: "down" }, { status: hevyState.routineStatus });
    const id = path.split("/")[1];
    if (method === "POST") {
      if (hevyState.routines.size >= hevyState.routineLimit) {
        return Response.json({ error: "routine-limit-exceeded" }, { status: 403 });
      }
      const created = `routine-${hevyState.routines.size + 1}`;
      hevyState.routines.set(created, body.routine);
      return Response.json({ routine: { id: created } }, { status: 201 });
    }
    if (!id) return Response.json({ page: 1, page_count: 1, routines: [...hevyState.routines.values()] });
    if (!hevyState.routines.has(id)) return new Response(null, { status: 404 });
    if (method === "PUT") hevyState.routines.set(id, body.routine);
    return Response.json({ routine: { id } });
  };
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
      return Response.json({ data: { id: `hevy-${hevyState.username}`, username: hevyState.username, weight_unit: "kg", is_pro: false } });
    }
    if (url.startsWith("https://api.hevyapp.com/v1/workouts/")) {
      return Response.json(hevyState.workout ?? { id: url.split("/").pop(), routine_id: null, exercises: [] }, {
        status: hevyState.workoutStatus,
      });
    }
    if (url.startsWith("https://api.hevyapp.com/v1/exercise_templates")) {
      hevyState.catalogRequests++;
      const page = Number(new URL(url).searchParams.get("page"));
      const template = (id: string, title: string, type: string, is_custom = false) => ({
        id, title, type, is_custom, primary_muscle_group: "chest", equipment: "barbell", thumbnail_url: null,
      });
      const pages = [
        [template("BENCH", "Bench Press", "weight_reps"), template("MINE", "My Lift", "weight_reps", true)],
        [template("RUN", "Running", "distance_duration"), template("STAIRS", "Stairs", "floors_duration")],
      ];
      return Response.json({ page, page_count: 2, exercise_templates: pages[page - 1] });
    }
    const path = new URL(url).pathname.replace("/v1/", "");
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(init.body as string) : null;
    if (/^routines(\/|$)/.test(path)) return routinesApi(path, method, body);
    if (path === "routine_folders") {
      if (method === "GET") return Response.json({ page: 1, page_count: 1, routine_folders: hevyState.folders });
      const folder = { id: hevyState.folders.length + 1, title: body.routine_folder.title };
      hevyState.folders.push(folder);
      return Response.json({ routine_folder: folder }, { status: 201 });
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
  const deliveries: string[] = [];
  const app = createApp({
    pingDb: async () => {},
    db,
    oauth,
    hevy,
    tokens,
    sessions: createSessions("x".repeat(32), false),
    catalog: createExerciseCatalog(hevy),
    enqueueDelivery: async (id) => deliveries.push(id),
    giveStarter: giveStarter && ((id) => giveStarter(db, id)),
    pushPublicKey: "public-key",
    webhookSecret: "shh",
    enqueueWorkoutEvent: async (id) => enqueued.push(id),
  });
  const enqueueDelivery = async (id: string) => deliveries.push(id);
  return { app, db, hevy, enqueued, deliveries, enqueueDelivery, tokens, cipher, hevyState };
}
