-- Challenges started without a slot can no longer be matched, so they wait for a free routine instead.
UPDATE "challenges" SET "status" = 'queued', "activated_at" = null, "due_at" = null WHERE "status" = 'active' AND "delivery_path" = 'no_slot';--> statement-breakpoint
ALTER TABLE "challenges" DROP COLUMN "delivery_path";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "email";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "email_verified_at";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "delivery_mode";--> statement-breakpoint
DROP TYPE "public"."delivery_mode";--> statement-breakpoint
DROP TYPE "public"."delivery_path";