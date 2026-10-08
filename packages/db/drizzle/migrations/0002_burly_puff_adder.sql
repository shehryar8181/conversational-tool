CREATE TYPE "public"."device_platform" AS ENUM('WINDOWS', 'MACOS', 'LINUX');--> statement-breakpoint
CREATE TABLE "devices" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"client_instance_id" uuid NOT NULL,
	"name" varchar(120) NOT NULL,
	"platform" "device_platform" NOT NULL,
	"app_version" varchar(64),
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "devices_user_client_instance_uidx" UNIQUE("user_id","client_instance_id")
);
--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "personal_owner_user_id" uuid;--> statement-breakpoint
-- Backfill personal owners only when exactly one OWNER membership exists.
UPDATE "workspaces" AS w
SET "personal_owner_user_id" = owners.user_id
FROM (
	SELECT wm.workspace_id, MIN(wm.user_id::text)::uuid AS user_id
	FROM "workspace_members" wm
	WHERE wm.role = 'OWNER'
	GROUP BY wm.workspace_id
	HAVING COUNT(*) = 1
) AS owners
WHERE w.id = owners.workspace_id
	AND w.type = 'PERSONAL'
	AND w.deleted_at IS NULL
	AND w.personal_owner_user_id IS NULL;--> statement-breakpoint
DO $$
DECLARE
	ambiguous_count integer;
BEGIN
	SELECT COUNT(*) INTO ambiguous_count
	FROM "workspaces" w
	WHERE w.type = 'PERSONAL'
		AND w.deleted_at IS NULL
		AND w.personal_owner_user_id IS NULL
		AND (
			SELECT COUNT(*) FROM "workspace_members" wm
			WHERE wm.workspace_id = w.id AND wm.role = 'OWNER'
		) <> 1;

	IF ambiguous_count > 0 THEN
		RAISE EXCEPTION
			'Migration 0002 cannot backfill personal_owner_user_id: % active PERSONAL workspace(s) have zero or multiple OWNER memberships. Remediate ownership before migrating.',
			ambiguous_count;
	END IF;
END $$;--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "devices_user_id_idx" ON "devices" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_personal_owner_user_id_fkey" FOREIGN KEY ("personal_owner_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "workspaces_personal_owner_active_uidx" ON "workspaces" USING btree ("personal_owner_user_id") WHERE "workspaces"."personal_owner_user_id" is not null and "workspaces"."deleted_at" is null and "workspaces"."type" = 'PERSONAL';--> statement-breakpoint
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_personal_owner_type_chk" CHECK ("workspaces"."personal_owner_user_id" is null or "workspaces"."type" = 'PERSONAL');
