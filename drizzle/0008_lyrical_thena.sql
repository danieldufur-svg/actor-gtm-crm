ALTER TYPE "public"."account_type" ADD VALUE 'general_contractor';--> statement-breakpoint
ALTER TYPE "public"."account_type" ADD VALUE 'subcontractor';--> statement-breakpoint
ALTER TYPE "public"."account_type" ADD VALUE 'warehouse';--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "company_size" text;