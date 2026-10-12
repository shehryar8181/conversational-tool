CREATE INDEX "product_analytics_events_user_name_idx" ON "product_analytics_events" USING btree ("user_id","event_name");
