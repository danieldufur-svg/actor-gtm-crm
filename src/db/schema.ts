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
} from "drizzle-orm/pg-core";

export const accountType = pgEnum("account_type", [
  "contractor",
  "dealer",
  "fleet_owner",
  "fleet_renter",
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
]);

export const channel = pgEnum("channel", ["email", "sms", "phone", "in_person"]);

export const activityKind = pgEnum("activity_kind", [
  "email",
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
  kind: activityKind("kind").notNull(),
  summary: text("summary").notNull(),
  integration: text("integration"),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  ...timestamps,
});

export const permits = pgTable("permits", {
  id: uuid("id").primaryKey().defaultRandom(),
  permitNumber: text("permit_number").notNull(),
  city: text("city").notNull(),
  scope: text("scope"),
  contractorName: text("contractor_name"),
  contractorLicense: text("contractor_license"),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
  issuedOn: date("issued_on"),
  ...timestamps,
});

export type Account = typeof accounts.$inferSelect;
export type Deployment = typeof deployments.$inferSelect;
export type Stage = (typeof stage.enumValues)[number];
export const STAGES = stage.enumValues;
