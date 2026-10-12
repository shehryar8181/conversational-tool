CREATE TABLE "resume_imports" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"status" varchar(32) NOT NULL,
	"original_filename" varchar(255) NOT NULL,
	"content_type" varchar(120) NOT NULL,
	"byte_size" integer NOT NULL,
	"extracted_text" text,
	"extracted_text_length" integer DEFAULT 0 NOT NULL,
	"structured_draft" jsonb,
	"failure_code" varchar(64),
	"failure_message" varchar(400),
	"ai_consent_at" timestamp with time zone,
	"analyzed_at" timestamp with time zone,
	"saved_at" timestamp with time zone,
	"discarded_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_professional_profiles" ADD COLUMN "experiences" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "user_professional_profiles" ADD COLUMN "certifications" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "user_professional_profiles" ADD COLUMN "languages" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "user_professional_profiles" ADD COLUMN "links" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "resume_imports" ADD CONSTRAINT "resume_imports_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "resume_imports_user_id_idx" ON "resume_imports" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "resume_imports_user_status_idx" ON "resume_imports" USING btree ("user_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "resume_imports_user_id_id_uidx" ON "resume_imports" USING btree ("user_id","id");