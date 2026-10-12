CREATE TABLE "privacy_export_requests" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"status" varchar(32) NOT NULL,
	"schema_version" varchar(16) NOT NULL,
	"cutoff_at" timestamp with time zone NOT NULL,
	"artifact_json" text,
	"artifact_bytes" integer,
	"categories_json" jsonb NOT NULL,
	"error_code" varchar(64),
	"error_message" varchar(500),
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "privacy_deletion_requests" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"status" varchar(32) NOT NULL,
	"phase" varchar(64) NOT NULL,
	"phases_json" jsonb NOT NULL,
	"error_code" varchar(64),
	"error_message" varchar(500),
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "privacy_export_requests" ADD CONSTRAINT "privacy_export_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "privacy_deletion_requests" ADD CONSTRAINT "privacy_deletion_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "privacy_export_requests_user_active_uidx" ON "privacy_export_requests" USING btree ("user_id") WHERE "status" in ('requested', 'processing', 'ready');
--> statement-breakpoint
CREATE INDEX "privacy_export_requests_user_id_idx" ON "privacy_export_requests" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX "privacy_export_requests_expires_at_idx" ON "privacy_export_requests" USING btree ("expires_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "privacy_deletion_requests_user_active_uidx" ON "privacy_deletion_requests" USING btree ("user_id") WHERE "status" in ('requested', 'processing');
--> statement-breakpoint
CREATE INDEX "privacy_deletion_requests_user_id_idx" ON "privacy_deletion_requests" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX "privacy_deletion_requests_status_idx" ON "privacy_deletion_requests" USING btree ("status");
