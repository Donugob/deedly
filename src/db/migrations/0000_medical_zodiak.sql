CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "two_factors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"secret" text NOT NULL,
	"backup_codes" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"full_name" varchar(255) NOT NULL,
	"email" varchar(255) NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"scn_number" varchar(50),
	"two_factor_enabled" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chamber_memberships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chamber_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" varchar(30) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_membership_chamber_user" UNIQUE("chamber_id","user_id"),
	CONSTRAINT "uq_membership_chamber_id" UNIQUE("chamber_id","id"),
	CONSTRAINT "chk_membership_role" CHECK ("chamber_memberships"."role" IN ('PRINCIPAL', 'ASSOCIATE', 'CLERK', 'ACCOUNTANT'))
);
--> statement-breakpoint
CREATE TABLE "chamber_sequences" (
	"chamber_id" uuid NOT NULL,
	"seq_key" varchar(64) NOT NULL,
	"last_value" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "chamber_sequences_chamber_id_seq_key_pk" PRIMARY KEY("chamber_id","seq_key")
);
--> statement-breakpoint
CREATE TABLE "chambers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"slug" varchar(100) NOT NULL,
	"rc_number" varchar(50),
	"email" varchar(255) NOT NULL,
	"phone" varchar(50),
	"address" text,
	"logo_url" text,
	"letterhead_header" text,
	"letterhead_footer" text,
	"bank_name" varchar(120),
	"bank_account_number" varchar(30),
	"bank_account_name" varchar(255),
	"timezone" varchar(64) DEFAULT 'Africa/Lagos' NOT NULL,
	"default_currency" char(3) DEFAULT 'NGN' NOT NULL,
	"default_commission_bps" integer DEFAULT 1000 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chambers_slug_unique" UNIQUE("slug"),
	CONSTRAINT "chk_chambers_commission_bps" CHECK ("chambers"."default_commission_bps" BETWEEN 0 AND 10000)
);
--> statement-breakpoint
CREATE TABLE "clients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chamber_id" uuid NOT NULL,
	"client_type" varchar(30) NOT NULL,
	"full_name" varchar(255) NOT NULL,
	"email" varchar(255),
	"phone" varchar(50) NOT NULL,
	"secondary_phone" varchar(50),
	"residential_address" text,
	"preferred_currency" char(3) DEFAULT 'NGN' NOT NULL,
	"bank_name" varchar(120),
	"account_number" varchar(30),
	"account_name" varchar(255),
	"custom_commission_bps" integer,
	"notes" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_clients_chamber_id" UNIQUE("chamber_id","id"),
	CONSTRAINT "chk_clients_type" CHECK ("clients"."client_type" IN ('INDIVIDUAL', 'CORPORATE', 'ESTATE_TRUST')),
	CONSTRAINT "chk_clients_commission_bps" CHECK ("clients"."custom_commission_bps" IS NULL OR "clients"."custom_commission_bps" BETWEEN 0 AND 10000)
);
--> statement-breakpoint
CREATE TABLE "properties" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chamber_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"title" varchar(255) NOT NULL,
	"property_type" varchar(50) NOT NULL,
	"address_line" text NOT NULL,
	"lga" varchar(100),
	"city" varchar(100) NOT NULL,
	"state" varchar(100) NOT NULL,
	"title_document_type" varchar(100),
	"title_registration_details" varchar(255),
	"survey_plan_number" varchar(100),
	"notes" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_properties_chamber_id" UNIQUE("chamber_id","id"),
	CONSTRAINT "chk_properties_type" CHECK ("properties"."property_type" IN ('BLOCK_OF_FLATS', 'DUPLEX', 'BUNGALOW', 'COMMERCIAL_PLAZA', 'WAREHOUSE', 'BARE_LAND'))
);
--> statement-breakpoint
CREATE TABLE "tenants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chamber_id" uuid NOT NULL,
	"full_name" varchar(255) NOT NULL,
	"email" varchar(255),
	"phone" varchar(50) NOT NULL,
	"whatsapp_phone" varchar(50),
	"occupation_or_business" varchar(255),
	"guarantor_name" varchar(255),
	"guarantor_phone" varchar(50),
	"id_type" varchar(50),
	"id_number" varchar(100),
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_tenants_chamber_id" UNIQUE("chamber_id","id")
);
--> statement-breakpoint
CREATE TABLE "units" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chamber_id" uuid NOT NULL,
	"property_id" uuid NOT NULL,
	"unit_label" varchar(100) NOT NULL,
	"unit_category" varchar(50) NOT NULL,
	"currency" char(3) DEFAULT 'NGN' NOT NULL,
	"target_annual_rent_minor" bigint DEFAULT 0 NOT NULL,
	"availability_override" varchar(30) DEFAULT 'NONE' NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_units_chamber_id" UNIQUE("chamber_id","id"),
	CONSTRAINT "uq_units_property_label" UNIQUE("property_id","unit_label"),
	CONSTRAINT "chk_units_category" CHECK ("units"."unit_category" IN ('RESIDENTIAL', 'COMMERCIAL', 'INDUSTRIAL', 'LAND')),
	CONSTRAINT "chk_units_target_rent" CHECK ("units"."target_annual_rent_minor" >= 0),
	CONSTRAINT "chk_units_override" CHECK ("units"."availability_override" IN ('NONE', 'UNDER_MAINTENANCE', 'LITIGATION_HOLD'))
);
--> statement-breakpoint
CREATE TABLE "rent_cycles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chamber_id" uuid NOT NULL,
	"tenancy_id" uuid NOT NULL,
	"cycle_number" integer NOT NULL,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"currency" char(3) DEFAULT 'NGN' NOT NULL,
	"rent_due_minor" bigint NOT NULL,
	"service_charge_due_minor" bigint DEFAULT 0 NOT NULL,
	"status" varchar(30) DEFAULT 'OPEN' NOT NULL,
	"waived_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_rent_cycles_chamber_id" UNIQUE("chamber_id","id"),
	CONSTRAINT "uq_rent_cycles_tenancy_num" UNIQUE("tenancy_id","cycle_number"),
	CONSTRAINT "chk_rent_cycles_num" CHECK ("rent_cycles"."cycle_number" >= 1),
	CONSTRAINT "chk_rent_cycles_rent" CHECK ("rent_cycles"."rent_due_minor" >= 0),
	CONSTRAINT "chk_rent_cycles_sc" CHECK ("rent_cycles"."service_charge_due_minor" >= 0),
	CONSTRAINT "chk_rent_cycles_status" CHECK ("rent_cycles"."status" IN ('OPEN', 'PARTIALLY_PAID', 'PAID', 'WAIVED', 'TERMINATED')),
	CONSTRAINT "chk_rent_cycles_dates" CHECK ("rent_cycles"."period_end" >= "rent_cycles"."period_start")
);
--> statement-breakpoint
CREATE TABLE "statutory_notices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chamber_id" uuid NOT NULL,
	"tenancy_id" uuid NOT NULL,
	"notice_type" varchar(30) NOT NULL,
	"status" varchar(30) DEFAULT 'DRAFT' NOT NULL,
	"landlord_instruction_ref" varchar(255),
	"issued_date" date,
	"served_date" date,
	"expires_date" date,
	"service_method" varchar(30),
	"served_by_name" varchar(255),
	"counsel_verified_by" uuid,
	"counsel_verified_at" timestamp with time zone,
	"waived_reason" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_statutory_notices_chamber_id" UNIQUE("chamber_id","id"),
	CONSTRAINT "chk_notices_type" CHECK ("statutory_notices"."notice_type" IN ('RENEWAL_DEMAND', 'NOTICE_TO_QUIT', 'SEVEN_DAY_INTENTION')),
	CONSTRAINT "chk_notices_status" CHECK ("statutory_notices"."status" IN ('DRAFT', 'SERVED', 'EXPIRED', 'WAIVED', 'SUPERSEDED')),
	CONSTRAINT "chk_notices_service_method" CHECK ("statutory_notices"."service_method" IS NULL OR "statutory_notices"."service_method" IN ('PERSONAL', 'SUBSTITUTED_PASTED', 'COURIER', 'EMAIL_WHATSAPP', 'OTHER'))
);
--> statement-breakpoint
CREATE TABLE "tenancies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chamber_id" uuid NOT NULL,
	"unit_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"tenancy_type" varchar(30) NOT NULL,
	"jurisdiction_state" varchar(100) DEFAULT 'Lagos' NOT NULL,
	"requires_notice_to_quit" boolean DEFAULT true NOT NULL,
	"notice_period_value" integer,
	"notice_period_unit" varchar(10),
	"anniversary_rule_applies" boolean DEFAULT false NOT NULL,
	"currency" char(3) DEFAULT 'NGN' NOT NULL,
	"agreed_rent_minor" bigint NOT NULL,
	"service_charge_minor" bigint DEFAULT 0 NOT NULL,
	"caution_deposit_minor" bigint DEFAULT 0 NOT NULL,
	"start_date" date NOT NULL,
	"current_cycle_start" date NOT NULL,
	"current_cycle_end" date NOT NULL,
	"next_rent_review_date" date,
	"status" varchar(30) DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_tenancies_chamber_id" UNIQUE("chamber_id","id"),
	CONSTRAINT "chk_tenancies_type" CHECK ("tenancies"."tenancy_type" IN ('WEEKLY', 'MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'YEARLY', 'FIXED_TERM')),
	CONSTRAINT "chk_tenancies_notice_value" CHECK ("tenancies"."notice_period_value" IS NULL OR "tenancies"."notice_period_value" > 0),
	CONSTRAINT "chk_tenancies_notice_unit" CHECK ("tenancies"."notice_period_unit" IS NULL OR "tenancies"."notice_period_unit" IN ('DAYS', 'WEEKS', 'MONTHS')),
	CONSTRAINT "chk_tenancies_agreed_rent" CHECK ("tenancies"."agreed_rent_minor" > 0),
	CONSTRAINT "chk_tenancies_service_charge" CHECK ("tenancies"."service_charge_minor" >= 0),
	CONSTRAINT "chk_tenancies_caution" CHECK ("tenancies"."caution_deposit_minor" >= 0),
	CONSTRAINT "chk_tenancies_status" CHECK ("tenancies"."status" IN ('ACTIVE', 'NOTICE_SERVED', 'IN_LITIGATION', 'TERMINATED', 'RENEWED_ARCHIVED')),
	CONSTRAINT "chk_tenancies_cycle_dates" CHECK ("tenancies"."current_cycle_end" >= "tenancies"."current_cycle_start"),
	CONSTRAINT "chk_tenancies_notice_rule" CHECK ("tenancies"."requires_notice_to_quit" = FALSE OR ("tenancies"."notice_period_value" IS NOT NULL AND "tenancies"."notice_period_unit" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "ledger_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chamber_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"property_id" uuid NOT NULL,
	"unit_id" uuid,
	"tenancy_id" uuid,
	"rent_cycle_id" uuid,
	"remittance_id" uuid,
	"transaction_group_id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"idempotency_key" varchar(128),
	"fund_bucket" varchar(30) NOT NULL,
	"entry_type" varchar(40) NOT NULL,
	"direction" varchar(6) NOT NULL,
	"currency" char(3) DEFAULT 'NGN' NOT NULL,
	"amount_minor" bigint NOT NULL,
	"payment_method" varchar(50),
	"bank_reference" varchar(120),
	"receipt_number" varchar(50),
	"period_covered_start" date,
	"period_covered_end" date,
	"expense_instruction_ref" varchar(255),
	"reversal_of_entry_id" uuid,
	"description" text NOT NULL,
	"recorded_by" uuid NOT NULL,
	"transaction_date" date DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_ledger_chamber_id" UNIQUE("chamber_id","id"),
	CONSTRAINT "chk_ledger_fund_bucket" CHECK ("ledger_entries"."fund_bucket" IN ('LANDLORD_TRUST', 'SERVICE_CHARGE', 'CAUTION_DEPOSIT', 'CHAMBER_REVENUE')),
	CONSTRAINT "chk_ledger_entry_type" CHECK ("ledger_entries"."entry_type" IN ('RENT_PAYMENT', 'SERVICE_CHARGE_PAYMENT', 'CAUTION_DEPOSIT_RECEIPT', 'CAUTION_DEPOSIT_REFUND', 'MANAGEMENT_FEE', 'AGENCY_FEE', 'LEGAL_FEE', 'PROPERTY_EXPENSE', 'CLIENT_REMITTANCE', 'VOID_REVERSAL')),
	CONSTRAINT "chk_ledger_direction" CHECK ("ledger_entries"."direction" IN ('CREDIT', 'DEBIT')),
	CONSTRAINT "chk_ledger_amount" CHECK ("ledger_entries"."amount_minor" > 0)
);
--> statement-breakpoint
CREATE TABLE "remittance_allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chamber_id" uuid NOT NULL,
	"remittance_id" uuid NOT NULL,
	"ledger_entry_id" uuid NOT NULL,
	"allocated_amount_minor" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_alloc_remittance_entry" UNIQUE("remittance_id","ledger_entry_id"),
	CONSTRAINT "chk_alloc_amount" CHECK ("remittance_allocations"."allocated_amount_minor" > 0)
);
--> statement-breakpoint
CREATE TABLE "remittances" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chamber_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"statement_number" varchar(50) NOT NULL,
	"currency" char(3) DEFAULT 'NGN' NOT NULL,
	"gross_collected_minor" bigint NOT NULL,
	"total_deductions_minor" bigint DEFAULT 0 NOT NULL,
	"net_payout_minor" bigint NOT NULL,
	"status" varchar(30) DEFAULT 'DRAFT' NOT NULL,
	"bank_reference" varchar(120),
	"paid_at" timestamp with time zone,
	"prepared_by" uuid NOT NULL,
	"approved_by" uuid,
	"void_reason" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_remittances_chamber_id" UNIQUE("chamber_id","id"),
	CONSTRAINT "uq_remittances_statement_num" UNIQUE("chamber_id","statement_number"),
	CONSTRAINT "chk_remit_gross" CHECK ("remittances"."gross_collected_minor" >= 0),
	CONSTRAINT "chk_remit_deductions" CHECK ("remittances"."total_deductions_minor" >= 0),
	CONSTRAINT "chk_remit_net" CHECK ("remittances"."net_payout_minor" >= 0),
	CONSTRAINT "chk_remit_math" CHECK ("remittances"."net_payout_minor" = "remittances"."gross_collected_minor" - "remittances"."total_deductions_minor"),
	CONSTRAINT "chk_remit_status" CHECK ("remittances"."status" IN ('DRAFT', 'APPROVED', 'PAID', 'VOIDED'))
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chamber_id" uuid NOT NULL,
	"actor_user_id" uuid,
	"action" varchar(100) NOT NULL,
	"target_table" varchar(50) NOT NULL,
	"target_id" uuid NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"ip_address" "inet",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chamber_id" uuid NOT NULL,
	"client_id" uuid,
	"property_id" uuid,
	"unit_id" uuid,
	"tenancy_id" uuid,
	"ledger_entry_id" uuid,
	"statutory_notice_id" uuid,
	"remittance_id" uuid,
	"document_category" varchar(50) NOT NULL,
	"file_name" varchar(255) NOT NULL,
	"storage_key" text NOT NULL,
	"storage_file_id" varchar(255),
	"sha256_checksum" char(64),
	"mime_type" varchar(100) NOT NULL,
	"file_size_bytes" bigint NOT NULL,
	"uploaded_by" uuid NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_documents_category" CHECK ("documents"."document_category" IN ('TITLE_DEED', 'POWER_OF_ATTORNEY', 'SURVEY_PLAN', 'TENANCY_AGREEMENT', 'QUIT_NOTICE', 'SEVEN_DAY_NOTICE', 'PROOF_OF_SERVICE', 'LANDLORD_INSTRUCTION', 'PAYMENT_RECEIPT', 'EXPENSE_INVOICE', 'REMITTANCE_STATEMENT', 'ID_CARD', 'OTHER')),
	CONSTRAINT "chk_documents_size" CHECK ("documents"."file_size_bytes" > 0),
	CONSTRAINT "chk_documents_entity" CHECK (num_nonnulls("documents"."client_id", "documents"."property_id", "documents"."unit_id", "documents"."tenancy_id", "documents"."ledger_entry_id", "documents"."statutory_notice_id", "documents"."remittance_id") >= 1)
);
--> statement-breakpoint
CREATE TABLE "notification_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chamber_id" uuid NOT NULL,
	"tenancy_id" uuid,
	"notification_key" varchar(120) NOT NULL,
	"channel" varchar(20) NOT NULL,
	"recipient" varchar(255) NOT NULL,
	"status" varchar(20) NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_notification_dedup" UNIQUE NULLS NOT DISTINCT("chamber_id","tenancy_id","notification_key","channel"),
	CONSTRAINT "chk_notif_channel" CHECK ("notification_logs"."channel" IN ('EMAIL', 'WHATSAPP', 'IN_APP')),
	CONSTRAINT "chk_notif_status" CHECK ("notification_logs"."status" IN ('QUEUED', 'SENT', 'FAILED'))
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "two_factors" ADD CONSTRAINT "two_factors_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chamber_memberships" ADD CONSTRAINT "chamber_memberships_chamber_id_chambers_id_fk" FOREIGN KEY ("chamber_id") REFERENCES "public"."chambers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chamber_memberships" ADD CONSTRAINT "chamber_memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chamber_sequences" ADD CONSTRAINT "chamber_sequences_chamber_id_chambers_id_fk" FOREIGN KEY ("chamber_id") REFERENCES "public"."chambers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clients" ADD CONSTRAINT "clients_chamber_id_chambers_id_fk" FOREIGN KEY ("chamber_id") REFERENCES "public"."chambers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "properties" ADD CONSTRAINT "properties_chamber_id_chambers_id_fk" FOREIGN KEY ("chamber_id") REFERENCES "public"."chambers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "properties" ADD CONSTRAINT "fk_properties_client_tenant" FOREIGN KEY ("chamber_id","client_id") REFERENCES "public"."clients"("chamber_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_chamber_id_chambers_id_fk" FOREIGN KEY ("chamber_id") REFERENCES "public"."chambers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "units" ADD CONSTRAINT "units_chamber_id_chambers_id_fk" FOREIGN KEY ("chamber_id") REFERENCES "public"."chambers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "units" ADD CONSTRAINT "fk_units_property_tenant" FOREIGN KEY ("chamber_id","property_id") REFERENCES "public"."properties"("chamber_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rent_cycles" ADD CONSTRAINT "rent_cycles_chamber_id_chambers_id_fk" FOREIGN KEY ("chamber_id") REFERENCES "public"."chambers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rent_cycles" ADD CONSTRAINT "fk_rent_cycles_tenancy_tenant" FOREIGN KEY ("chamber_id","tenancy_id") REFERENCES "public"."tenancies"("chamber_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "statutory_notices" ADD CONSTRAINT "statutory_notices_chamber_id_chambers_id_fk" FOREIGN KEY ("chamber_id") REFERENCES "public"."chambers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "statutory_notices" ADD CONSTRAINT "statutory_notices_counsel_verified_by_users_id_fk" FOREIGN KEY ("counsel_verified_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "statutory_notices" ADD CONSTRAINT "fk_notices_tenancy_tenant" FOREIGN KEY ("chamber_id","tenancy_id") REFERENCES "public"."tenancies"("chamber_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenancies" ADD CONSTRAINT "tenancies_chamber_id_chambers_id_fk" FOREIGN KEY ("chamber_id") REFERENCES "public"."chambers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenancies" ADD CONSTRAINT "fk_tenancies_unit_tenant" FOREIGN KEY ("chamber_id","unit_id") REFERENCES "public"."units"("chamber_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenancies" ADD CONSTRAINT "fk_tenancies_tenant_tenant" FOREIGN KEY ("chamber_id","tenant_id") REFERENCES "public"."tenants"("chamber_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_chamber_id_chambers_id_fk" FOREIGN KEY ("chamber_id") REFERENCES "public"."chambers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "fk_ledger_client_tenant" FOREIGN KEY ("chamber_id","client_id") REFERENCES "public"."clients"("chamber_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "fk_ledger_property_tenant" FOREIGN KEY ("chamber_id","property_id") REFERENCES "public"."properties"("chamber_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "fk_ledger_unit_tenant" FOREIGN KEY ("chamber_id","unit_id") REFERENCES "public"."units"("chamber_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "fk_ledger_tenancy_tenant" FOREIGN KEY ("chamber_id","tenancy_id") REFERENCES "public"."tenancies"("chamber_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "fk_ledger_cycle_tenant" FOREIGN KEY ("chamber_id","rent_cycle_id") REFERENCES "public"."rent_cycles"("chamber_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "fk_ledger_remittance_tenant" FOREIGN KEY ("chamber_id","remittance_id") REFERENCES "public"."remittances"("chamber_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "fk_ledger_reversal_self" FOREIGN KEY ("chamber_id","reversal_of_entry_id") REFERENCES "public"."ledger_entries"("chamber_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "remittance_allocations" ADD CONSTRAINT "remittance_allocations_chamber_id_chambers_id_fk" FOREIGN KEY ("chamber_id") REFERENCES "public"."chambers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "remittance_allocations" ADD CONSTRAINT "fk_alloc_remittance_tenant" FOREIGN KEY ("chamber_id","remittance_id") REFERENCES "public"."remittances"("chamber_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "remittance_allocations" ADD CONSTRAINT "fk_alloc_ledger_tenant" FOREIGN KEY ("chamber_id","ledger_entry_id") REFERENCES "public"."ledger_entries"("chamber_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "remittances" ADD CONSTRAINT "remittances_chamber_id_chambers_id_fk" FOREIGN KEY ("chamber_id") REFERENCES "public"."chambers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "remittances" ADD CONSTRAINT "remittances_prepared_by_users_id_fk" FOREIGN KEY ("prepared_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "remittances" ADD CONSTRAINT "remittances_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "remittances" ADD CONSTRAINT "fk_remittances_client_tenant" FOREIGN KEY ("chamber_id","client_id") REFERENCES "public"."clients"("chamber_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_chamber_id_chambers_id_fk" FOREIGN KEY ("chamber_id") REFERENCES "public"."chambers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_chamber_id_chambers_id_fk" FOREIGN KEY ("chamber_id") REFERENCES "public"."chambers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "fk_documents_client_tenant" FOREIGN KEY ("chamber_id","client_id") REFERENCES "public"."clients"("chamber_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "fk_documents_property_tenant" FOREIGN KEY ("chamber_id","property_id") REFERENCES "public"."properties"("chamber_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "fk_documents_unit_tenant" FOREIGN KEY ("chamber_id","unit_id") REFERENCES "public"."units"("chamber_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "fk_documents_tenancy_tenant" FOREIGN KEY ("chamber_id","tenancy_id") REFERENCES "public"."tenancies"("chamber_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "fk_documents_ledger_tenant" FOREIGN KEY ("chamber_id","ledger_entry_id") REFERENCES "public"."ledger_entries"("chamber_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "fk_documents_notice_tenant" FOREIGN KEY ("chamber_id","statutory_notice_id") REFERENCES "public"."statutory_notices"("chamber_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "fk_documents_remittance_tenant" FOREIGN KEY ("chamber_id","remittance_id") REFERENCES "public"."remittances"("chamber_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_logs" ADD CONSTRAINT "notification_logs_chamber_id_chambers_id_fk" FOREIGN KEY ("chamber_id") REFERENCES "public"."chambers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_logs" ADD CONSTRAINT "fk_notif_tenancy_tenant" FOREIGN KEY ("chamber_id","tenancy_id") REFERENCES "public"."tenancies"("chamber_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_rent_cycles_open" ON "rent_cycles" USING btree ("chamber_id","tenancy_id","status") WHERE "rent_cycles"."status" IN ('OPEN', 'PARTIALLY_PAID');--> statement-breakpoint
CREATE UNIQUE INDEX "idx_one_live_tenancy_per_unit" ON "tenancies" USING btree ("unit_id") WHERE "tenancies"."status" IN ('ACTIVE', 'NOTICE_SERVED', 'IN_LITIGATION');--> statement-breakpoint
CREATE INDEX "idx_tenancies_chamber_expiry" ON "tenancies" USING btree ("chamber_id","current_cycle_end") WHERE "tenancies"."status" IN ('ACTIVE', 'NOTICE_SERVED', 'IN_LITIGATION');--> statement-breakpoint
CREATE UNIQUE INDEX "idx_ledger_idempotency" ON "ledger_entries" USING btree ("chamber_id","idempotency_key") WHERE "ledger_entries"."idempotency_key" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_ledger_receipt_number" ON "ledger_entries" USING btree ("chamber_id","receipt_number") WHERE "ledger_entries"."receipt_number" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_ledger_single_reversal" ON "ledger_entries" USING btree ("chamber_id","reversal_of_entry_id") WHERE "ledger_entries"."reversal_of_entry_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_ledger_chamber_client_bucket" ON "ledger_entries" USING btree ("chamber_id","client_id","fund_bucket","currency","transaction_date");--> statement-breakpoint
CREATE INDEX "idx_ledger_group" ON "ledger_entries" USING btree ("chamber_id","transaction_group_id");--> statement-breakpoint
CREATE INDEX "idx_remittance_alloc_entry" ON "remittance_allocations" USING btree ("chamber_id","ledger_entry_id");--> statement-breakpoint
CREATE INDEX "idx_audit_chamber_time" ON "audit_logs" USING btree ("chamber_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_documents_property" ON "documents" USING btree ("chamber_id","property_id") WHERE "documents"."archived_at" IS NULL;