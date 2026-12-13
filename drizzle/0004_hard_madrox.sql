ALTER TABLE "accounts" ADD COLUMN "temperature" text;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "qualified" boolean DEFAULT false NOT NULL;