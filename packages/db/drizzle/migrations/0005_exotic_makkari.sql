CREATE TABLE "conversation_sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"title" varchar(200),
	"status" varchar(32) DEFAULT 'active' NOT NULL,
	"conversation_mode" varchar(64),
	"turn_count" integer DEFAULT 0 NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"last_activity_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "conversation_turns" (
	"id" uuid PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"turn_index" integer NOT NULL,
	"question_text" text NOT NULL,
	"answer_text" text,
	"conversation_mode" varchar(64),
	"request_kind" varchar(64) DEFAULT 'assistance' NOT NULL,
	"trigger_type" varchar(64),
	"automatic" boolean DEFAULT false NOT NULL,
	"completed_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "conversation_sessions" ADD CONSTRAINT "conversation_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "conversation_turns" ADD CONSTRAINT "conversation_turns_session_id_conversation_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."conversation_sessions"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "conversation_turns" ADD CONSTRAINT "conversation_turns_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "conversation_sessions_user_activity_idx" ON "conversation_sessions" USING btree ("user_id","last_activity_at");--> statement-breakpoint
CREATE INDEX "conversation_sessions_user_id_idx" ON "conversation_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "conversation_sessions_user_id_id_uidx" ON "conversation_sessions" USING btree ("user_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "conversation_turns_session_request_uidx" ON "conversation_turns" USING btree ("session_id","request_id");--> statement-breakpoint
CREATE UNIQUE INDEX "conversation_turns_session_index_uidx" ON "conversation_turns" USING btree ("session_id","turn_index");--> statement-breakpoint
CREATE INDEX "conversation_turns_session_id_idx" ON "conversation_turns" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "conversation_turns_user_id_idx" ON "conversation_turns" USING btree ("user_id");