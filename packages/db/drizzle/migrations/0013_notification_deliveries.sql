CREATE TABLE IF NOT EXISTS "notification_deliveries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"idempotency_key" varchar(128) NOT NULL,
	"notification_type" varchar(64) NOT NULL,
	"channel" varchar(16) NOT NULL,
	"user_id" uuid,
	"recipient_email" varchar(320) NOT NULL,
	"status" varchar(32) NOT NULL,
	"attempt_count" integer NOT NULL,
	"max_attempts" integer NOT NULL,
	"template_id" varchar(96) NOT NULL,
	"template_version" varchar(32) NOT NULL,
	"variables_json" text NOT NULL,
	"provider" varchar(64),
	"provider_message_id" varchar(191),
	"error_category" varchar(64),
	"correlation_id" varchar(128),
	"next_attempt_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE cascade;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "notification_deliveries_idempotency_uidx" ON "notification_deliveries" USING btree ("idempotency_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notification_deliveries_status_next_idx" ON "notification_deliveries" USING btree ("status","next_attempt_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notification_deliveries_user_created_idx" ON "notification_deliveries" USING btree ("user_id","created_at");
