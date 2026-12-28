import { boolean, index, integer, jsonb, pgEnum, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import type { ChallengeSpec } from "../challenges/metrics.ts";

const timestamptz = (name: string) => timestamp(name, { withTimezone: true });

export const deliveryMode = pgEnum("delivery_mode", ["auto", "slot", "no_slot"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  hevyUserId: text("hevy_user_id").notNull().unique(),
  username: text("username").notNull(),
  profilePic: text("profile_pic"),
  isPro: boolean("is_pro").notNull().default(false),
  units: text("units").notNull().default("kg"),
  email: text("email"),
  emailVerifiedAt: timestamptz("email_verified_at"),
  deliveryMode: deliveryMode("delivery_mode").notNull().default("auto"),
  slotRoutineId: text("slot_routine_id"),
  slotFolderId: text("slot_folder_id"),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
});

export const oauthTokens = pgTable("oauth_tokens", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  accessTokenEnc: text("access_token_enc").notNull(),
  refreshTokenEnc: text("refresh_token_enc").notNull(),
  expiresAt: timestamptz("expires_at").notNull(),
  scopes: text("scopes"),
  updatedAt: timestamptz("updated_at").notNull().defaultNow(),
});

export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workoutId: text("workout_id").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    receivedAt: timestamptz("received_at").notNull().defaultNow(),
    processedAt: timestamptz("processed_at"),
    error: text("error"),
  },
  (t) => [unique().on(t.workoutId, t.userId)],
);

/** "pending" means created but not accepted by anyone yet. */
export const challengeStatus = pgEnum("challenge_status", [
  "pending",
  "queued",
  "active",
  "completed",
  "partial",
  "missed",
  "declined",
  "cancelled",
]);

export const challenges = pgTable(
  "challenges",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    senderId: uuid("sender_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    message: text("message").notNull().default(""),
    spec: jsonb("spec").$type<ChallengeSpec>().notNull(),
    dueInDays: integer("due_in_days").notNull(),
    status: challengeStatus("status").notNull().default("pending"),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (t) => [index().on(t.senderId)],
);
