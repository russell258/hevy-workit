CREATE TYPE "public"."delivery_mode" AS ENUM('auto', 'slot', 'no_slot');--> statement-breakpoint
CREATE TABLE "oauth_tokens" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"access_token_enc" text NOT NULL,
	"refresh_token_enc" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"scopes" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hevy_user_id" text NOT NULL,
	"username" text NOT NULL,
	"profile_pic" text,
	"is_pro" boolean DEFAULT false NOT NULL,
	"units" text DEFAULT 'kg' NOT NULL,
	"email" text,
	"email_verified_at" timestamp with time zone,
	"delivery_mode" "delivery_mode" DEFAULT 'auto' NOT NULL,
	"slot_routine_id" text,
	"slot_folder_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_hevy_user_id_unique" UNIQUE("hevy_user_id")
);
--> statement-breakpoint
ALTER TABLE "oauth_tokens" ADD CONSTRAINT "oauth_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;