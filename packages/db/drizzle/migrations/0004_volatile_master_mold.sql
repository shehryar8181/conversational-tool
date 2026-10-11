CREATE TABLE "user_professional_profiles" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"professional_summary" text,
	"current_role" varchar(120),
	"industry" varchar(120),
	"skills" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"projects" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"achievements" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"education" text,
	"goals" text,
	"personalization_enabled" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_professional_profiles" ADD CONSTRAINT "user_professional_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "user_professional_profiles_user_id_uidx" ON "user_professional_profiles" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "user_professional_profiles_user_id_idx" ON "user_professional_profiles" USING btree ("user_id");