ALTER TYPE "public"."lead_source" ADD VALUE 'enr_top_400';--> statement-breakpoint
CREATE TABLE "enr_firms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"list_year" integer NOT NULL,
	"rank" integer NOT NULL,
	"name" text NOT NULL,
	"location" text,
	"revenue_mil" real,
	"new_contracts_mil" real,
	"industrial_petroleum_pct" integer DEFAULT 0 NOT NULL,
	"telecom_pct" integer DEFAULT 0 NOT NULL,
	"markets" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"account_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "enr_firms" ADD CONSTRAINT "enr_firms_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "enr_firms_year_name" ON "enr_firms" USING btree ("list_year","name");