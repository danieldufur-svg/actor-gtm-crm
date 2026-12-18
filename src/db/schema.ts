import {
  pgTable,
  pgEnum,
  uuid,
  text,
  integer,
  real,
  timestamp,
  date,
  boolean,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

export const accountType = pgEnum("account_type", [
  "contractor",
  "dealer",
  "fleet_owner",
  "fleet_renter",
  "general_contractor",
  "subcontractor",
  "warehouse",
]);

export const stage = pgEnum("stage", [
  "sourced",
  "contacted",
  "site_visit",
  "closed",
  "installed",
  "live",
]);

export const leadSource = pgEnum("lead_source", [
  "permit",
  "cslb",
  "places",
  "dealer_network",
  "walk_up",
  "referral",
  "fleet_rental",
  "manual_import",
  "job_posting",
  "website_demo",
  "instagram_ad",
  "enr_ad",
  "enr_top_400",
]);

export const channel = pgEnum("channel", ["email", "sms", "phone", "in_person"]);

export const activityKind = pgEnum("activity_kind", [
  "email",
  "gift_basket",
  "job_application",
  "sms",
  "call",
  "site_visit",
  "walk_up",
  "agreement",
  "install",
  "note",
  "system",
]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

export const accounts = pgTable("accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  type: accountType("type").notNull().default("contractor"),
  stage: stage("stage").notNull().default("sourced"),
  source: leadSource("source").notNull().default("manual_import"),
  city: text("city"),
  licenseNumber: text("license_number"),
  licenseClasses: text("license_classes"),
  fleetSize: integer("fleet_size"),
  category: text("category"), // see src/lib/outreach.ts PROSPECT_CATEGORIES
  outreachMedium: text("outreach_medium"), // see src/lib/outreach.ts CONTACT_MEDIUMS
  temperature: text("temperature"), // hot | warm | cold, see src/lib/outreach.ts TEMPERATURES
  fit: text("fit"), // good | fine | poor: how good a target they are, apart from how interested (src/lib/outreach.ts FITS)
  qualified: boolean("qualified").notNull().default(false),
  companySize: text("company_size"), // employee band, see src/lib/outreach.ts COMPANY_SIZES
  pipeline: text("pipeline").notNull().default("demo"), // demo | rental, see src/lib/rentals.ts
  rentalStage: text("rental_stage").notNull().default("inquiry"), // used when pipeline = rental
  salesStage: text("sales_stage").notNull().default("prospect"), // used when pipeline = sales
  qualification: jsonb("qualification").$type<Record<string, "yes" | "no">>().notNull().default({}), // src/lib/qualification.ts
  score: integer("score"),
  nextStep: text("next_step"),
  isSample: boolean("is_sample").notNull().default(false),
  ...timestamps,
});

export const contacts = pgTable("contacts", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  role: text("role"),
  email: text("email"),
  phone: text("phone"),
  preferredChannel: channel("preferred_channel"),
  ...timestamps,
});

export const machines = pgTable("machines", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  make: text("make").notNull(),
  model: text("model").notNull(),
  kind: text("kind"),
  serial: text("serial"),
  year: integer("year"), // model year
  hourMeter: integer("hour_meter"),
  ...timestamps,
});

export const deployments = pgTable("deployments", {
  id: uuid("id").primaryKey().defaultRandom(),
  machineId: uuid("machine_id")
    .notNull()
    .references(() => machines.id, { onDelete: "cascade" }),
  unitId: text("unit_id").notNull(),
  installedOn: date("installed_on"),
  lastHeartbeatAt: timestamp("last_heartbeat_at", { withTimezone: true }),
  dataHours7d: real("data_hours_7d").notNull().default(0),
  ...timestamps,
});

export const activities = pgTable("activities", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  contactId: uuid("contact_id").references(() => contacts.id, { onDelete: "set null" }),
  kind: activityKind("kind").notNull(),
  outcome: text("outcome"), // calls: see src/lib/calls.ts CALL_OUTCOMES
  summary: text("summary").notNull(),
  transcript: text("transcript"), // calls: full transcript (uploaded recording or pasted)
  details: jsonb("details").$type<Record<string, unknown>>(), // calls: extracted notes, provider, duration
  integration: text("integration"),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  ...timestamps,
});

export const permits = pgTable(
  "permits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    source: text("source").notNull(), // "sf" | "san_jose" | ...
    permitNumber: text("permit_number").notNull(),
    city: text("city").notNull(),
    address: text("address"),
    description: text("description"),
    workType: text("work_type"),
    subtype: text("subtype"),
    valuation: real("valuation"),
    issuedOn: date("issued_on"),
    contractorName: text("contractor_name"),
    contractorLicense: text("contractor_license"),
    ownerBuilder: boolean("owner_builder").notNull().default(false),
    lat: real("lat"),
    lng: real("lng"),
    sourceUrl: text("source_url"),
    score: integer("score").notNull().default(0),
    tier: text("tier").notNull().default("low"), // lead | watch | low
    reasons: jsonb("reasons").$type<string[]>().notNull().default([]),
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [uniqueIndex("permits_source_number").on(t.source, t.permitNumber), index("permits_score").on(t.score)],
);

/** A job ad that signals a company needs equipment help (see src/lib/job-postings.ts). */
export const jobPostings = pgTable(
  "job_postings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    type: text("type").notNull(), // operator | gc
    city: text("city"),
    url: text("url"),
    board: text("board"), // indeed | linkedin | craigslist | company site | other
    postedOn: date("posted_on"),
    notes: text("notes"),
    ...timestamps,
  },
  (t) => [uniqueIndex("job_postings_account_title").on(t.accountId, t.title)],
);

/** CSLB license list rows (public business records). */
export const licenses = pgTable("licenses", {
  licenseNumber: text("license_number").primaryKey(),
  businessName: text("business_name").notNull(),
  address: text("address"),
  city: text("city"),
  county: text("county"),
  zip: text("zip"),
  phone: text("phone"),
  status: text("status"),
  classifications: jsonb("classifications").$type<string[]>().notNull().default([]),
  heavyScore: integer("heavy_score").notNull().default(0),
  expiresOn: date("expires_on"),
  ...timestamps,
});

/** ENR Top 400 firms kept for petroleum / telecom work (src/lib/enr.ts). Businesses only. */
export const enrFirms = pgTable(
  "enr_firms",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    listYear: integer("list_year").notNull(),
    rank: integer("rank").notNull(),
    name: text("name").notNull(),
    location: text("location"),
    revenueMil: real("revenue_mil"),
    newContractsMil: real("new_contracts_mil"),
    industrialPetroleumPct: integer("industrial_petroleum_pct").notNull().default(0),
    telecomPct: integer("telecom_pct").notNull().default(0),
    markets: jsonb("markets").$type<Record<string, number>>().notNull().default({}),
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [uniqueIndex("enr_firms_year_name").on(t.listYear, t.name)],
);

/** Emails written by automations (src/lib/automations.ts). Never sent by the app: you send them yourself. */
export const emailDrafts = pgTable(
  "email_drafts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }),
    contactId: uuid("contact_id").references(() => contacts.id, { onDelete: "set null" }),
    toEmail: text("to_email"),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    rule: text("rule").notNull(), // src/lib/automations.ts RULES
    sequenceId: text("sequence_id").notNull(), // src/lib/sequences.ts SEQUENCES
    step: integer("step").notNull().default(1),
    status: text("status").notNull().default("draft"), // draft | sent | skipped
    sentAt: timestamp("sent_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [uniqueIndex("email_drafts_account_seq_step").on(t.accountId, t.sequenceId, t.step), index("email_drafts_status").on(t.status)],
);

/** Clay-style enrichment results, one value per company and column (src/lib/enrich.ts). */
export const enrichments = pgTable(
  "enrichments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }),
    field: text("field").notNull(),
    value: text("value"),
    provider: text("provider").notNull(),
    mode: text("mode").notNull(), // mock | live
    ...timestamps,
  },
  (t) => [uniqueIndex("enrichments_account_field").on(t.accountId, t.field)],
);

/** Small app settings (which automation rules are on, sender name). */
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<unknown>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const syncRuns = pgTable("sync_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  integration: text("integration").notNull(), // "permits" | "cslb"
  mode: text("mode").notNull(), // live | mock | file
  ok: boolean("ok").notNull(),
  stats: jsonb("stats").$type<Record<string, number>>().notNull().default({}),
  error: text("error"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
});

export type Account = typeof accounts.$inferSelect;
export type Deployment = typeof deployments.$inferSelect;
export type Permit = typeof permits.$inferSelect;
export type Stage = (typeof stage.enumValues)[number];
export const STAGES = stage.enumValues;
