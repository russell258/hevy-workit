import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import pg from "pg";
import * as schema from "./schema.ts";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export function createDb(connectionString: string) {
  const pool = new pg.Pool({ connectionString, connectionTimeoutMillis: 3000 });
  // Without a listener, a dropped idle connection crashes the process.
  pool.on("error", (err) => console.error("Postgres pool error:", err.message));
  return { pool, db: drizzle(pool, { schema }) };
}
