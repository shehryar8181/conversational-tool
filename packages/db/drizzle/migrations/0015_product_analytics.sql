ALTER TABLE "users" ADD COLUMN "product_analytics_enabled" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
CREATE TABLE "product_analytics_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"event_name" varchar(64) NOT NULL,
	"schema_version" varchar(16) NOT NULL,
	"surface" varchar(16) NOT NULL,
	"properties_json" jsonb NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "product_analytics_events" ADD CONSTRAINT "product_analytics_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE cascade;
--> statement-breakpoint
CREATE INDEX "product_analytics_events_user_id_idx" ON "product_analytics_events" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX "product_analytics_events_occurred_at_idx" ON "product_analytics_events" USING btree ("occurred_at");
--> statement-breakpoint
CREATE INDEX "product_analytics_events_name_occurred_idx" ON "product_analytics_events" USING btree ("event_name","occurred_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "product_analytics_events_id_uidx" ON "product_analytics_events" USING btree ("id");
