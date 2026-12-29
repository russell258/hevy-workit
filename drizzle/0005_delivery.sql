CREATE TYPE "public"."delivery_path" AS ENUM('slot', 'no_slot');--> statement-breakpoint
CREATE TABLE "slot_loads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"challenge_id" uuid NOT NULL,
	"loaded_at" timestamp with time zone NOT NULL,
	"unloaded_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "challenges" ADD COLUMN "recipient_id" uuid;--> statement-breakpoint
ALTER TABLE "challenges" ADD COLUMN "queue_position" integer;--> statement-breakpoint
ALTER TABLE "challenges" ADD COLUMN "delivery_path" "delivery_path";--> statement-breakpoint
ALTER TABLE "challenges" ADD COLUMN "activated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "challenges" ADD COLUMN "due_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "time_zone" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "delivery_error" text;--> statement-breakpoint
ALTER TABLE "slot_loads" ADD CONSTRAINT "slot_loads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slot_loads" ADD CONSTRAINT "slot_loads_challenge_id_challenges_id_fk" FOREIGN KEY ("challenge_id") REFERENCES "public"."challenges"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "slot_loads_user_id_index" ON "slot_loads" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_recipient_id_users_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "challenges_recipient_id_index" ON "challenges" USING btree ("recipient_id");--> statement-breakpoint
UPDATE "challenges" SET "recipient_id" = "pairs"."recipient_id" FROM "pairs" WHERE "pairs"."id" = "challenges"."pair_id";--> statement-breakpoint
CREATE UNIQUE INDEX "challenges_one_active_per_recipient" ON "challenges" USING btree ("recipient_id") WHERE "challenges"."status" = 'active';