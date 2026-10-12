CREATE TABLE "model_routing_overrides" (
	"operation" varchar(64) PRIMARY KEY NOT NULL,
	"primary_model_id" varchar(96) NOT NULL,
	"fallback_model_ids" jsonb NOT NULL,
	"allow_fallback" boolean NOT NULL,
	"revision" integer NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"updated_by_user_id" uuid
);
--> statement-breakpoint
ALTER TABLE "ai_usage_events" ADD COLUMN "routing_policy_id" varchar(96);--> statement-breakpoint
ALTER TABLE "ai_usage_events" ADD COLUMN "routing_revision" integer;--> statement-breakpoint
ALTER TABLE "model_routing_overrides" ADD CONSTRAINT "model_routing_overrides_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE cascade;