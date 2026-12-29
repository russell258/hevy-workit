import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgEnum, pgTable, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { ChallengeResult, ChallengeSpec } from "../challenges/metrics.ts";

const timestamptz = (name: string) => timestamp(name, { withTimezone: true });

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  hevyUserId: text("hevy_user_id").notNull().unique(),
  username: text("username").notNull(),
  isPro: boolean("is_pro").notNull().default(false),
  units: text("units").notNull().default("kg"),
  slotRoutineId: text("slot_routine_id"),
  slotFolderId: text("slot_folder_id"),
  timeZone: text("time_zone"),
  /** The slot still shows a challenge that no longer exists, because its sender deleted their account. */
  slotNeedsClearing: boolean("slot_needs_clearing").notNull().default(false),
  /** Since when Hevy has refused us, usually because the user disconnected the app there. */
  disconnectedAt: timestamptz("disconnected_at"),
  /** Why the last delivery to this user's Hevy account failed, or null when it worked. */
  deliveryError: text("delivery_error").$type<"reconnect" | "hevy" | "full">(),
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
  /** Set when the challenge was sent straight to someone. Nobody else can accept it. */
  forUserId: uuid("for_user_id").references(() => users.id, { onDelete: "set null" }),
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

/** The in-app inbox, and the outbox for pushes: pushedAt is null until a push was attempted. */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    challengeId: uuid("challenge_id")
      .notNull()
      .references(() => challenges.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    readAt: timestamptz("read_at"),
    pushedAt: timestamptz("pushed_at"),
  },
  (t) => [unique().on(t.userId, t.challengeId, t.kind), index().on(t.userId, t.createdAt)],
);

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (t) => [index().on(t.userId)],
);

/** Values the app makes for itself. Secrets in here are encrypted with ENCRYPTION_KEY. */
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});
