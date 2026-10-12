CREATE INDEX IF NOT EXISTS "admin_audit_logs_action_created_idx" ON "admin_audit_logs" USING btree ("action","created_at");
