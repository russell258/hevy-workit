import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgEnum, pgTable, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { ChallengeResult, ChallengeSpec } from "../challenges/metrics.ts";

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
  timeZone: text("time_zone"),
  /** Why the last delivery to this user's Hevy account failed, or null when it worked. */
  deliveryError: text("delivery_error").$type<"reconnect" | "hevy">(),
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

export const shareLevel = pgEnum("share_level", ["summary", "detailed"]);

/** One row per sender and recipient. It records what the recipient agreed to share with that sender. */
export const pairs = pgTable(
  "pairs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    senderId: uuid("sender_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    recipientId: uuid("recipient_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    shareLevel: shareLevel("share_level").notNull().default("summary"),
    sharingEnabled: boolean("sharing_enabled").notNull(),
    consentedAt: timestamptz("consented_at").notNull(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (t) => [unique().on(t.senderId, t.recipientId), index().on(t.recipientId)],
);

export const deliveryPath = pgEnum("delivery_path", ["slot", "no_slot"]);

export const challenges = pgTable(
  "challenges",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    senderId: uuid("sender_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    pairId: uuid("pair_id").references(() => pairs.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    message: text("message").notNull().default(""),
    spec: jsonb("spec").$type<ChallengeSpec>().notNull(),
    dueInMinutes: integer("due_in_minutes").notNull(),
    status: challengeStatus("status").notNull().default("pending"),
    recipientId: uuid("recipient_id").references(() => users.id, { onDelete: "set null" }),
    /** Only set when the recipient reorders the queue; lower goes first. */
    queuePosition: integer("queue_position"),
    deliveryPath: deliveryPath("delivery_path"),
    activatedAt: timestamptz("activated_at"),
    dueAt: timestamptz("due_at"),
    completedAt: timestamptz("completed_at"),
    completedWorkoutId: text("completed_workout_id"),
    result: jsonb("result").$type<ChallengeResult>(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (t) => [
    index().on(t.senderId),
    index().on(t.pairId),
    index().on(t.recipientId),
    uniqueIndex("challenges_one_active_per_recipient").on(t.recipientId).where(sql`${t.status} = 'active'`),
  ],
);

/** One link per challenge. The first person to accept it takes the challenge. */
export const invites = pgTable("invites", {
  id: uuid("id").primaryKey().defaultRandom(),
  challengeId: uuid("challenge_id")
    .notNull()
    .unique()
    .references(() => challenges.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  expiresAt: timestamptz("expires_at").notNull(),
  acceptedBy: uuid("accepted_by").references(() => users.id, { onDelete: "set null" }),
  acceptedAt: timestamptz("accepted_at"),
});

/** What was in a user's challenge routine, and when. unloadedAt is null for its current contents. */
export const slotLoads = pgTable(
  "slot_loads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    challengeId: uuid("challenge_id")
      .notNull()
      .references(() => challenges.id, { onDelete: "cascade" }),
    loadedAt: timestamptz("loaded_at").notNull(),
    unloadedAt: timestamptz("unloaded_at"),
  },
  (t) => [index().on(t.userId)],
);
