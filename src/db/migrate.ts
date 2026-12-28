import { join } from "node:path";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import type * as schema from "./schema.ts";

export async function runMigrations(db: NodePgDatabase<typeof schema>) {
  await migrate(db, { migrationsFolder: join(import.meta.dirname, "../../drizzle") });
  console.log("Migrations applied");
}
