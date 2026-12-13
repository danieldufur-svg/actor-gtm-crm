ALTER TABLE "accounts" ADD COLUMN "pipeline" text DEFAULT 'demo' NOT NULL;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "rental_stage" text DEFAULT 'inquiry' NOT NULL;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "qualification" jsonb DEFAULT '{}'::jsonb NOT NULL;