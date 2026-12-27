import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema.ts";

export function createDb(connectionString: string) {
  const pool = new pg.Pool({ connectionString, connectionTimeoutMillis: 3000 });
  // Without a listener, a dropped idle connection crashes the process.
  pool.on("error", (err) => console.error("Postgres pool error:", err.message));
  return { pool, db: drizzle(pool, { schema }) };
}
