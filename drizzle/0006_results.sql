ALTER TABLE "challenges" ADD COLUMN "completed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "challenges" ADD COLUMN "completed_workout_id" text;--> statement-breakpoint
ALTER TABLE "challenges" ADD COLUMN "result" jsonb;