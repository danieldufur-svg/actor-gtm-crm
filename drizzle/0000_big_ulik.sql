CREATE TYPE "public"."account_type" AS ENUM('contractor', 'dealer', 'fleet_owner', 'fleet_renter');--> statement-breakpoint
CREATE TYPE "public"."activity_kind" AS ENUM('email', 'sms', 'call', 'site_visit', 'walk_up', 'agreement', 'install', 'note', 'system');--> statement-breakpoint
CREATE TYPE "public"."channel" AS ENUM('email', 'sms', 'phone', 'in_person');--> statement-breakpoint
CREATE TYPE "public"."lead_source" AS ENUM('permit', 'cslb', 'places', 'dealer_network', 'walk_up', 'referral', 'fleet_rental', 'manual_import');--> statement-breakpoint
CREATE TYPE "public"."stage" AS ENUM('sourced', 'contacted', 'site_visit', 'closed', 'installed', 'live');--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"type" "account_type" DEFAULT 'contractor' NOT NULL,
	"stage" "stage" DEFAULT 'sourced' NOT NULL,
	"source" "lead_source" DEFAULT 'manual_import' NOT NULL,
	"city" text,
	"license_number" text,
	"license_classes" text,
	"fleet_size" integer,
	"score" integer,
	"next_step" text,
	"is_sample" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "activities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"kind" "activity_kind" NOT NULL,
	"summary" text NOT NULL,
	"integration" text,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"name" text NOT NULL,
	"role" text,
	"email" text,
	"phone" text,
	"preferred_channel" "channel",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "deployments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"machine_id" uuid NOT NULL,
	"unit_id" text NOT NULL,
	"installed_on" date,
	"last_heartbeat_at" timestamp with time zone,
	"data_hours_7d" real DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "licenses" (
	"license_number" text PRIMARY KEY NOT NULL,
	"business_name" text NOT NULL,
	"address" text,
	"city" text,
	"county" text,
	"zip" text,
	"phone" text,
	"status" text,
	"classifications" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"heavy_score" integer DEFAULT 0 NOT NULL,
	"expires_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "machines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"make" text NOT NULL,
	"model" text NOT NULL,
	"kind" text,
	"serial" text,
	"hour_meter" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "permits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" text NOT NULL,
	"permit_number" text NOT NULL,
	"city" text NOT NULL,
	"address" text,
	"description" text,
	"work_type" text,
	"subtype" text,
	"valuation" real,
	"issued_on" date,
	"contractor_name" text,
	"contractor_license" text,
	"owner_builder" boolean DEFAULT false NOT NULL,
	"lat" real,
	"lng" real,
	"source_url" text,
	"score" integer DEFAULT 0 NOT NULL,
	"tier" text DEFAULT 'low' NOT NULL,
	"reasons" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"account_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sync_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"integration" text NOT NULL,
	"mode" text NOT NULL,
	"ok" boolean NOT NULL,
	"stats" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"error" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deployments" ADD CONSTRAINT "deployments_machine_id_machines_id_fk" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "machines" ADD CONSTRAINT "machines_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permits" ADD CONSTRAINT "permits_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "permits_source_number" ON "permits" USING btree ("source","permit_number");--> statement-breakpoint
CREATE INDEX "permits_score" ON "permits" USING btree ("score");