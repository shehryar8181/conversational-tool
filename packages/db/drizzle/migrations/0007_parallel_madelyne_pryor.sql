CREATE TABLE "ai_usage_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"attempt_id" uuid NOT NULL,
	"correlation_id" varchar(128) NOT NULL,
	"user_id" uuid NOT NULL,
	"device_id" uuid,
	"session_id" uuid,
	"feature" varchar(64) NOT NULL,
	"operation" varchar(64) NOT NULL,
	"provider" varchar(64) NOT NULL,
	"model" varchar(128) NOT NULL,
	"provider_request_id" varchar(191),
	"outcome" varchar(32) NOT NULL,
	"measurement_source" varchar(32) NOT NULL,
	"input_tokens" integer,
	"output_tokens" integer,
	"total_tokens" integer,
	"cached_input_tokens" integer,
	"reasoning_tokens" integer,
	"started_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_usage_events" ADD CONSTRAINT "ai_usage_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "ai_usage_events_attempt_id_uidx" ON "ai_usage_events" USING btree ("attempt_id");--> statement-breakpoint
CREATE INDEX "ai_usage_events_user_completed_idx" ON "ai_usage_events" USING btree ("user_id","completed_at");--> statement-breakpoint
CREATE INDEX "ai_usage_events_completed_at_idx" ON "ai_usage_events" USING btree ("completed_at");--> statement-breakpoint
CREATE INDEX "ai_usage_events_user_feature_idx" ON "ai_usage_events" USING btree ("user_id","feature");--> statement-breakpoint
CREATE INDEX "ai_usage_events_correlation_idx" ON "ai_usage_events" USING btree ("correlation_id");