CREATE INDEX "idx_accounts_user_id" ON "accounts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_sessions_user_id" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_verifications_identifier" ON "verifications" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "idx_membership_user_active" ON "chamber_memberships" USING btree ("user_id","is_active");--> statement-breakpoint
CREATE INDEX "idx_properties_chamber_client" ON "properties" USING btree ("chamber_id","client_id");--> statement-breakpoint
CREATE INDEX "idx_units_chamber_property" ON "units" USING btree ("chamber_id","property_id");--> statement-breakpoint
CREATE INDEX "idx_notices_chamber_tenancy" ON "statutory_notices" USING btree ("chamber_id","tenancy_id");--> statement-breakpoint
CREATE INDEX "idx_tenancies_chamber_unit" ON "tenancies" USING btree ("chamber_id","unit_id");--> statement-breakpoint
CREATE INDEX "idx_tenancies_chamber_tenant" ON "tenancies" USING btree ("chamber_id","tenant_id");--> statement-breakpoint
CREATE INDEX "idx_remittances_chamber_client_status" ON "remittances" USING btree ("chamber_id","client_id","status");--> statement-breakpoint
CREATE INDEX "idx_documents_chamber_created" ON "documents" USING btree ("chamber_id","created_at");