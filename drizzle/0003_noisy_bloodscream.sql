ALTER TYPE "public"."activity_kind" ADD VALUE 'job_application' BEFORE 'sms';--> statement-breakpoint
ALTER TYPE "public"."lead_source" ADD VALUE 'job_posting';--> statement-breakpoint
CREATE TABLE "job_postings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"title" text NOT NULL,
	"type" text NOT NULL,
	"city" text,
	"url" text,
	"board" text,
	"posted_on" date,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "job_postings" ADD CONSTRAINT "job_postings_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "job_postings_account_title" ON "job_postings" USING btree ("account_id","title");