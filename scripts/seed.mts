/**
 * Sample data for the demo. Every account is flagged isSample = true and the UI labels it,
 * so it can never be mistaken for real prospects. Re-running replaces the old sample rows.
 */
import { eq } from "drizzle-orm";
import { createDb } from "../src/db/client";
import { accounts, activities, contacts, deployments, machines } from "../src/db/schema";

const db = await createDb();
const now = Date.now();
const hoursAgo = (h: number) => new Date(now - h * 3600_000);

await db.delete(accounts).where(eq(accounts.isSample, true));

type Seed = {
  name: string;
  type: "contractor" | "dealer" | "fleet_owner" | "fleet_renter" | "general_contractor" | "subcontractor" | "warehouse";
  stage: "sourced" | "contacted" | "site_visit" | "closed" | "installed" | "live";
  source: "permit" | "cslb" | "places" | "dealer_network" | "walk_up" | "referral" | "fleet_rental";
  city: string;
  fleetSize?: number;
  score?: number;
  nextStep?: string;
  lastTouchDaysAgo?: number; // so the sample board shows deals that have gone quiet
  temperature?: "hot" | "warm" | "cold";
  qualified?: boolean;
  comment?: string;
  category?: "warehouses";
  medium?: "cold_email" | "cold_call" | "gift_basket";
  machines?: { make: string; model: string; kind: string; unit?: string; hb?: number | null; hours?: number }[];
};

const seeds: Seed[] = [
  { name: "Sample Bayside Distribution Warehouse", type: "warehouse", stage: "sourced", source: "places", city: "Hayward", fleetSize: 4, category: "warehouses", medium: "cold_email", nextStep: "Cold email to facilities manager" },
  { name: "Sample Peninsula Cold Storage", temperature: "hot", qualified: true, comment: "Ops director wants to see a demo on their reach trucks first.",  type: "warehouse", stage: "contacted", source: "walk_up", city: "South San Francisco", fleetSize: 3, category: "warehouses", medium: "gift_basket", nextStep: "Gift basket delivered, call Thu" },
  { name: "Sample East Bay Logistics Yard", temperature: "hot", qualified: true,  type: "warehouse", stage: "site_visit", source: "referral", city: "Oakland", fleetSize: 6, category: "warehouses", medium: "cold_call", nextStep: "Yard walk Mon 8:00" },
    { name: "Peninsula Equipment Sales", temperature: "warm",  lastTouchDaysAgo: 31, type: "dealer", stage: "sourced", source: "places", city: "Redwood City", score: 74, nextStep: "Intro to dealer principal" },
  { name: "Bayview Site Prep", temperature: "warm", qualified: true, comment: "9 machines, mostly compact excavators. Owner answers texts, not email.",  lastTouchDaysAgo: 6, type: "subcontractor", stage: "contacted", source: "referral", city: "Concord", fleetSize: 9, medium: "cold_call", nextStep: "Book yard visit" },
  { name: "Coastal Trench Co.", temperature: "cold",  lastTouchDaysAgo: 23, type: "fleet_renter", stage: "contacted", source: "fleet_rental", city: "Hayward", medium: "cold_email", nextStep: "Follow-up email day 3" },
  { name: "Delta Valley Grading", temperature: "warm", qualified: true,  lastTouchDaysAgo: 18, type: "subcontractor", stage: "site_visit", source: "walk_up", city: "Livermore", fleetSize: 6, nextStep: "Yard visit Tue 7:00" },
  { name: "Mission Hill Excavating", temperature: "hot", qualified: true,  type: "subcontractor", stage: "closed", source: "referral", city: "San Francisco", nextStep: "Install Thu, 3 units" },
  {
    name: "Redwood Civil", type: "general_contractor", stage: "installed", source: "cslb", city: "San Mateo", nextStep: "Confirm first heartbeat",
    machines: [{ make: "Bobcat", model: "E35", kind: "excavator", unit: "AU-0131", hb: null }],
  },
  {
    name: "Ridgeview Contractors", type: "general_contractor", stage: "live", source: "dealer_network", city: "San Jose", fleetSize: 5, nextStep: "Instrument Deere 210G",
    machines: [
      { make: "Caterpillar", model: "308 CR", kind: "excavator", unit: "AU-0117", hb: 0.03, hours: 46.5 },
      { make: "Kubota", model: "KX040", kind: "excavator", unit: "AU-0118", hb: 0.1, hours: 39 },
      { make: "Caterpillar", model: "906", kind: "wheel loader", unit: "AU-0124", hb: 1, hours: 31.2 },
      { make: "Deere", model: "210G", kind: "excavator" },
    ],
  },
  {
    name: "Sierra Paving", type: "subcontractor", stage: "live", source: "dealer_network", city: "Oakland", nextStep: "Unit quiet: call fleet manager",
    machines: [{ make: "Volvo", model: "EC35", kind: "excavator", unit: "AU-0109", hb: 52, hours: 0 }],
  },
];

// Clearly-sample people with numbers from the 555-01xx range reserved for fiction.
const SAMPLE_PEOPLE = ["Avery", "Blake", "Casey", "Devon", "Emery", "Finley", "Harper", "Jules", "Kendall", "Morgan", "Reese"];
let n = 0;

for (const s of seeds) {
  const [acct] = await db
    .insert(accounts)
    .values({ name: s.name, type: s.type, stage: s.stage, source: s.source, city: s.city, fleetSize: s.fleetSize, score: s.score, nextStep: s.nextStep, category: s.category, outreachMedium: s.medium, temperature: s.temperature, qualified: s.qualified ?? false, isSample: true })
    .returning();

  const person = SAMPLE_PEOPLE[n % SAMPLE_PEOPLE.length];
  await db.insert(contacts).values({
    accountId: acct.id,
    name: `${person} Sample`,
    role: s.type === "dealer" ? "Dealer principal" : s.category === "warehouses" ? "Facilities manager" : "Fleet manager",
    phone: `+1415555${String(100 + n).padStart(4, "0")}`,
    email: `${person.toLowerCase()}@example.com`,
    preferredChannel: "phone",
  });
  n++;
  await db.insert(activities).values({ accountId: acct.id, kind: "system", summary: `Lead created from ${s.source.replace("_", " ")}`, integration: s.source, occurredAt: hoursAgo(24 * 30) });
  if (s.comment) await db.insert(activities).values({ accountId: acct.id, kind: "note", integration: "comment", summary: `Sample: ${s.comment}`, occurredAt: hoursAgo(24 * (s.lastTouchDaysAgo ?? 2)) });
  if (s.lastTouchDaysAgo) {
    await db.insert(activities).values({ accountId: acct.id, kind: "call", outcome: "connected", summary: "Sample: last call", occurredAt: hoursAgo(24 * s.lastTouchDaysAgo) });
  }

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



const { addSampleOperatorJobs, addSampleRentals, addSampleWarehouses, backfillSampleOutreach } = await import("../src/integrations/samples/warehouses");
const extra = (await addSampleWarehouses(db, { force: true })) + (await addSampleRentals(db));
await addSampleOperatorJobs(db);
await backfillSampleOutreach(db);
console.log(`Seeded ${seeds.length + extra} sample accounts. Run npm run sync:permits for real permit signals.`);
process.exit(0);
