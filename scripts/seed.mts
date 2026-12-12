/**
 * Sample data for the demo. Every account is flagged isSample = true and the UI labels it,
 * so it can never be mistaken for real prospects. Re-running replaces the old sample rows.
 */
import { eq } from "drizzle-orm";
import { createDb } from "../src/db/client";
import { accounts, activities, contacts, deployments, machines, permits } from "../src/db/schema";

const db = await createDb();
const now = Date.now();
const hoursAgo = (h: number) => new Date(now - h * 3600_000);

await db.delete(accounts).where(eq(accounts.isSample, true));
await db.delete(permits);

type Seed = {
  name: string;
  type: "contractor" | "dealer" | "fleet_owner" | "fleet_renter";
  stage: "sourced" | "contacted" | "site_visit" | "closed" | "installed" | "live";
  source: "permit" | "cslb" | "places" | "dealer_network" | "walk_up" | "referral" | "fleet_rental";
  city: string;
  fleetSize?: number;
  score?: number;
  nextStep?: string;
  machines?: { make: string; model: string; kind: string; unit?: string; hb?: number | null; hours?: number }[];
};

const seeds: Seed[] = [
  { name: "Ridgeline Earthworks", type: "contractor", stage: "sourced", source: "permit", city: "San Jose", score: 86, nextStep: "Text principal re: grading permit" },
  { name: "Peninsula Equipment Sales", type: "dealer", stage: "sourced", source: "places", city: "Redwood City", score: 74, nextStep: "Intro to dealer principal" },
  { name: "Bayview Site Prep", type: "fleet_owner", stage: "contacted", source: "permit", city: "Concord", fleetSize: 9, nextStep: "Book yard visit" },
  { name: "Coastal Trench Co.", type: "fleet_renter", stage: "contacted", source: "fleet_rental", city: "Hayward", nextStep: "Follow-up email day 3" },
  { name: "Delta Valley Grading", type: "contractor", stage: "site_visit", source: "walk_up", city: "Livermore", fleetSize: 6, nextStep: "Yard visit Tue 7:00" },
  { name: "Mission Hill Excavating", type: "contractor", stage: "closed", source: "referral", city: "San Francisco", nextStep: "Install Thu, 3 units" },
  {
    name: "Redwood Civil", type: "contractor", stage: "installed", source: "cslb", city: "San Mateo", nextStep: "Confirm first heartbeat",
    machines: [{ make: "Bobcat", model: "E35", kind: "excavator", unit: "AU-0131", hb: null }],
  },
  {
    name: "Ridgeview Contractors", type: "contractor", stage: "live", source: "permit", city: "San Jose", fleetSize: 5, nextStep: "Instrument Deere 210G",
    machines: [
      { make: "Caterpillar", model: "308 CR", kind: "excavator", unit: "AU-0117", hb: 0.03, hours: 46.5 },
      { make: "Kubota", model: "KX040", kind: "excavator", unit: "AU-0118", hb: 0.1, hours: 39 },
      { make: "Caterpillar", model: "906", kind: "wheel loader", unit: "AU-0124", hb: 1, hours: 31.2 },
      { make: "Deere", model: "210G", kind: "excavator" },
    ],
  },
  {
    name: "Sierra Paving", type: "contractor", stage: "live", source: "dealer_network", city: "Oakland", nextStep: "Unit quiet: call fleet manager",
    machines: [{ make: "Volvo", model: "EC35", kind: "excavator", unit: "AU-0109", hb: 52, hours: 0 }],
  },
];

for (const s of seeds) {
  const [acct] = await db
    .insert(accounts)
    .values({ name: s.name, type: s.type, stage: s.stage, source: s.source, city: s.city, fleetSize: s.fleetSize, score: s.score, nextStep: s.nextStep, isSample: true })
    .returning();

  await db.insert(contacts).values({ accountId: acct.id, name: "[Sample contact]", role: s.type === "dealer" ? "Dealer principal" : "Fleet manager", preferredChannel: "sms" });
  await db.insert(activities).values({ accountId: acct.id, kind: "system", summary: `Lead created from ${s.source.replace("_", " ")}`, integration: s.source, occurredAt: hoursAgo(24 * 30) });

  for (const m of s.machines ?? []) {
    const [machine] = await db.insert(machines).values({ accountId: acct.id, make: m.make, model: m.model, kind: m.kind }).returning();
    if (m.unit) {
      await db.insert(deployments).values({
        machineId: machine.id,
        unitId: m.unit,
        installedOn: new Date(now - 20 * 86400_000).toISOString().slice(0, 10),
        lastHeartbeatAt: m.hb === null || m.hb === undefined ? null : hoursAgo(m.hb),
        dataHours7d: m.hours ?? 0,
      });
    }
  }
}

await db.insert(permits).values([
  { permitNumber: "GR-26-0412", city: "San Jose", scope: "Mass grading, 4.2 acres", contractorName: "Ridgeline Earthworks", contractorLicense: "A" },
  { permitNumber: "EX-26-1178", city: "Oakland", scope: "Foundation excavation", contractorName: "Harbor Point Builders", contractorLicense: "B" },
  { permitNumber: "GR-26-0397", city: "Concord", scope: "Site grading + trench", contractorName: "Bayview Site Prep", contractorLicense: "C-12" },
]);

console.log(`Seeded ${seeds.length} sample accounts and 3 sample permits.`);
process.exit(0);
