CREATE TABLE "paddle_subscriptions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"paddle_subscription_id" varchar(128) NOT NULL,
	"paddle_customer_id" varchar(128) NOT NULL,
	"plan_id" varchar(64) NOT NULL,
	"paddle_price_id" varchar(128),
	"status" varchar(32) NOT NULL,
	"next_billed_at" timestamp with time zone,
	"current_period_starts_at" timestamp with time zone,
	"current_period_ends_at" timestamp with time zone,
	"scheduled_change_action" varchar(64),
	"scheduled_change_effective_at" timestamp with time zone,
	"canceled_at" timestamp with time zone,
	"paused_at" timestamp with time zone,
	"last_event_occurred_at" timestamp with time zone,
	"last_event_id" varchar(128),
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "paddle_subscriptions" ADD CONSTRAINT "paddle_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE cascade;
--> statement-breakpoint
CREATE UNIQUE INDEX "paddle_subscriptions_provider_uidx" ON "paddle_subscriptions" USING btree ("paddle_subscription_id");
--> statement-breakpoint
CREATE INDEX "paddle_subscriptions_user_idx" ON "paddle_subscriptions" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX "paddle_subscriptions_customer_idx" ON "paddle_subscriptions" USING btree ("paddle_customer_id");
