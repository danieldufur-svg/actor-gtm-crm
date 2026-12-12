ALTER TYPE "public"."activity_kind" ADD VALUE 'gift_basket' BEFORE 'sms';--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "category" text;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "outreach_medium" text;