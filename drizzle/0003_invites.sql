CREATE TYPE "public"."share_level" AS ENUM('summary', 'detailed');--> statement-breakpoint
CREATE TABLE "invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"challenge_id" uuid NOT NULL,
	"token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_by" uuid,
	"accepted_at" timestamp with time zone,
	CONSTRAINT "invites_challenge_id_unique" UNIQUE("challenge_id"),
	CONSTRAINT "invites_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "pairs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sender_id" uuid NOT NULL,
	"recipient_id" uuid NOT NULL,
	"share_level" "share_level" DEFAULT 'summary' NOT NULL,
	"sharing_enabled" boolean NOT NULL,
	"consented_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pairs_sender_id_recipient_id_unique" UNIQUE("sender_id","recipient_id")
);
--> statement-breakpoint
ALTER TABLE "challenges" ADD COLUMN "pair_id" uuid;--> statement-breakpoint
ALTER TABLE "challenges" ADD COLUMN "due_in_minutes" integer;--> statement-breakpoint
UPDATE "challenges" SET "due_in_minutes" = "due_in_days" * 1440;--> statement-breakpoint
ALTER TABLE "challenges" ALTER COLUMN "due_in_minutes" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_challenge_id_challenges_id_fk" FOREIGN KEY ("challenge_id") REFERENCES "public"."challenges"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_accepted_by_users_id_fk" FOREIGN KEY ("accepted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pairs" ADD CONSTRAINT "pairs_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pairs" ADD CONSTRAINT "pairs_recipient_id_users_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pairs_recipient_id_index" ON "pairs" USING btree ("recipient_id");--> statement-breakpoint
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_pair_id_pairs_id_fk" FOREIGN KEY ("pair_id") REFERENCES "public"."pairs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "challenges_pair_id_index" ON "challenges" USING btree ("pair_id");