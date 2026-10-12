CREATE TABLE "ai_quota_reservations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"attempt_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"policy_key" varchar(64) NOT NULL,
	"feature" varchar(64) NOT NULL,
	"operation" varchar(64) NOT NULL,
	"status" varchar(32) NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"window_end" timestamp with time zone NOT NULL,
	"reserved_requests" integer DEFAULT 1 NOT NULL,
	"reserved_output_tokens" integer,
	"finalized_requests" integer,
	"finalized_input_tokens" integer,
	"finalized_output_tokens" integer,
	"finalized_total_tokens" integer,
	"measurement_source" varchar(32),
	"outcome" varchar(32),
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"finalized_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "entitlement_assignments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"policy_key" varchar(64) NOT NULL,
	"source" varchar(64) DEFAULT 'system' NOT NULL,
	"effective_from" timestamp with time zone NOT NULL,
	"effective_to" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_quota_reservations" ADD CONSTRAINT "ai_quota_reservations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "entitlement_assignments" ADD CONSTRAINT "entitlement_assignments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "ai_quota_reservations_attempt_uidx" ON "ai_quota_reservations" USING btree ("attempt_id");--> statement-breakpoint
CREATE INDEX "ai_quota_reservations_user_window_idx" ON "ai_quota_reservations" USING btree ("user_id","window_start","window_end");--> statement-breakpoint
CREATE INDEX "ai_quota_reservations_user_status_idx" ON "ai_quota_reservations" USING btree ("user_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "entitlement_assignments_user_uidx" ON "entitlement_assignments" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "entitlement_assignments_policy_idx" ON "entitlement_assignments" USING btree ("policy_key");