import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, expect, test } from "vitest";
import { oauthTokens, users } from "../src/db/schema.ts";

const db = drizzle(new PGlite());

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "drizzle" });
});

test("hevy_user_id is unique and deleting a user deletes their tokens", async () => {
  const [user] = await db.insert(users).values({ hevyUserId: "h1", username: "sam" }).returning();
  expect(user).toMatchObject({ deliveryMode: "auto", isPro: false });
  await expect(db.insert(users).values({ hevyUserId: "h1", username: "alex" })).rejects.toThrow();

  await db
    .insert(oauthTokens)
    .values({ userId: user!.id, accessTokenEnc: "a", refreshTokenEnc: "r", expiresAt: new Date() });
  await db.delete(users);
  expect(await db.select().from(oauthTokens)).toHaveLength(0);
});
