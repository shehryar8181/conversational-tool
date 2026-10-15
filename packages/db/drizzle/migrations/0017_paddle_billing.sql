CREATE TABLE "paddle_checkout_attempts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"plan_id" varchar(64) NOT NULL,
	"paddle_price_id" varchar(128) NOT NULL,
	"paddle_transaction_id" varchar(128),
	"status" varchar(32) NOT NULL,
	"failure_code" varchar(64),
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "paddle_webhook_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"paddle_event_id" varchar(128) NOT NULL,
	"event_type" varchar(128) NOT NULL,
	"paddle_transaction_id" varchar(128),
	"checkout_attempt_id" uuid,
	"processing_status" varchar(32) NOT NULL,
	"processed_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "paddle_checkout_attempts" ADD CONSTRAINT "paddle_checkout_attempts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE cascade;
--> statement-breakpoint
ALTER TABLE "paddle_webhook_events" ADD CONSTRAINT "paddle_webhook_events_checkout_attempt_id_paddle_checkout_attempts_id_fk" FOREIGN KEY ("checkout_attempt_id") REFERENCES "public"."paddle_checkout_attempts"("id") ON DELETE set null ON UPDATE cascade;
--> statement-breakpoint
CREATE INDEX "paddle_checkout_attempts_user_idx" ON "paddle_checkout_attempts" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX "paddle_checkout_attempts_user_plan_idx" ON "paddle_checkout_attempts" USING btree ("user_id","plan_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "paddle_checkout_attempts_txn_uidx" ON "paddle_checkout_attempts" USING btree ("paddle_transaction_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "paddle_webhook_events_event_uidx" ON "paddle_webhook_events" USING btree ("paddle_event_id");
--> statement-breakpoint
CREATE INDEX "paddle_webhook_events_txn_idx" ON "paddle_webhook_events" USING btree ("paddle_transaction_id");
--> statement-breakpoint
CREATE INDEX "paddle_webhook_events_attempt_idx" ON "paddle_webhook_events" USING btree ("checkout_attempt_id");
