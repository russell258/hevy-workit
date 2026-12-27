import { join } from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { requireEnv } from "../config.ts";
import { createDb } from "./client.ts";

const { db, pool } = createDb(requireEnv("DATABASE_URL"));
try {
  await migrate(db, { migrationsFolder: join(import.meta.dirname, "../../drizzle") });
  console.log("Migrations applied");
} finally {
  await pool.end();
}
