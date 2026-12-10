ALTER TABLE "statutory_notices" ADD COLUMN "drafted_by" uuid;--> statement-breakpoint
ALTER TABLE "statutory_notices" ADD COLUMN "custom_body" text;--> statement-breakpoint
ALTER TABLE "statutory_notices" ADD CONSTRAINT "statutory_notices_drafted_by_users_id_fk" FOREIGN KEY ("drafted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;