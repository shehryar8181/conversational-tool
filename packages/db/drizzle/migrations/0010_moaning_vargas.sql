CREATE TABLE "prompt_active_versions" (
	"prompt_key" varchar(96) PRIMARY KEY NOT NULL,
	"version_id" uuid NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"updated_by_user_id" uuid
);
--> statement-breakpoint
CREATE TABLE "prompt_versions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"prompt_key" varchar(96) NOT NULL,
	"version_number" integer NOT NULL,
	"status" varchar(16) NOT NULL,
	"content" text NOT NULL,
	"created_by_user_id" uuid,
	"published_by_user_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"published_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "ai_usage_events" ADD COLUMN "prompt_key" varchar(96);--> statement-breakpoint
ALTER TABLE "ai_usage_events" ADD COLUMN "prompt_version" varchar(32);--> statement-breakpoint
ALTER TABLE "prompt_active_versions" ADD CONSTRAINT "prompt_active_versions_version_id_prompt_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."prompt_versions"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "prompt_active_versions" ADD CONSTRAINT "prompt_active_versions_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "prompt_versions" ADD CONSTRAINT "prompt_versions_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "prompt_versions" ADD CONSTRAINT "prompt_versions_published_by_user_id_users_id_fk" FOREIGN KEY ("published_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "prompt_versions_key_number_uidx" ON "prompt_versions" USING btree ("prompt_key","version_number");--> statement-breakpoint
CREATE INDEX "prompt_versions_key_status_idx" ON "prompt_versions" USING btree ("prompt_key","status");