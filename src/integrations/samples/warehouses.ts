import { and, asc, eq, inArray } from "drizzle-orm";
import { OUTREACH_KIND_IDS, sampleContactDaysAgo, stageMeansContacted } from "@/lib/calls";
import type { Db } from "@/db/client";
import { accounts, activities, contacts, syncRuns } from "@/db/schema";
import { addJobPosting } from "@/integrations/jobs/add";

/**
 * Made-up Bay Area warehouses that need forklift help, for demos. Every one is flagged
 * isSample, named "Sample …", with 555-01xx phone numbers (reserved for fiction).
 */
export const SAMPLE_WAREHOUSES = [
  { name: "Sample Port of Oakland Cold Storage", city: "Oakland", size: "51–200", forklifts: 18, temp: "hot", medium: "cold_call", person: "Quinn Sample", role: "Warehouse operations manager", phone: "+14155550141", job: "Forklift Operator - Cold Storage (Nights)", next: "Call Quinn about the night-shift forklift shortage", comment: "Posting for 3 forklift drivers for the third time this quarter." },
  { name: "Sample Hayward Distribution Center", city: "Hayward", size: "201–500", forklifts: 32, temp: "warm", medium: "cold_email", person: "Rowan Sample", role: "Site director", phone: "+14155550142", job: "Reach Truck Operator", next: "Email Rowan the one-machine pilot offer", comment: null },
  { name: "Sample Fremont 3PL Logistics", city: "Fremont", size: "51–200", forklifts: 14, temp: "warm", medium: "gift_basket", person: "Sage Sample", role: "Fleet & facilities lead", phone: "+14155550143", job: "Forklift Driver - Day Shift", next: "Drop off a gift basket for Sage", comment: "Mixed fleet: sit-down counterbalance + reach trucks." },
  { name: "Sample San Leandro Building Supply Yard", city: "San Leandro", size: "11–50", forklifts: 6, temp: "hot", medium: "cold_call", person: "Ellis Sample", role: "Yard manager", phone: "+14155550144", job: "Yard Loader / Forklift Operator", next: "Book a yard walk with Ellis", comment: "Runs a wheel loader in the yard too, good fit for autonomy." },
  { name: "Sample Richmond Freight Warehouse", city: "Richmond", size: "51–200", forklifts: 11, temp: "cold", medium: "cold_email", person: "Hayden Sample", role: "Operations supervisor", phone: "+14155550145", job: "Order Picker / Forklift Operator", next: "Follow up in January", comment: null },
  { name: "Sample South City Food Distribution", city: "South San Francisco", size: "201–500", forklifts: 24, temp: "warm", medium: "job_application", person: "Dakota Sample", role: "Distribution center GM", phone: "+14155550146", job: "Forklift Operator - Food Distribution", next: "Reply through their forklift job posting", comment: null },
] as const;

const MARKER = "sample-warehouses-v1";

/**
 * Adds the sample warehouses once per database (a sync_runs marker records it), skipping any
 * that already exist by name. Safe to run on every deploy.
 */
export async function addSampleWarehouses(db: Db, opts: { force?: boolean } = {}): Promise<number> {
  if (!opts.force) {
    const done = await db.select({ id: syncRuns.id }).from(syncRuns).where(eq(syncRuns.integration, MARKER)).limit(1);
    if (done.length) return 0;
  }
  let added = 0;
  for (const w of SAMPLE_WAREHOUSES) {
    const exists = await db.select({ id: accounts.id }).from(accounts).where(eq(accounts.name, w.name)).limit(1);
    if (exists.length) continue;
    const [a] = await db
      .insert(accounts)
      .values({
        name: w.name, type: "warehouse", category: "warehouses", companySize: w.size, fleetSize: w.forklifts,
        stage: "sourced", source: "job_posting", city: w.city, temperature: w.temp, outreachMedium: w.medium,
        nextStep: w.next, isSample: true,
      })
      .returning({ id: accounts.id });
    await db.insert(contacts).values({ accountId: a.id, name: w.person, role: w.role, phone: w.phone, email: `${w.person.split(" ")[0].toLowerCase()}@example.com`, preferredChannel: "phone" });
    await addJobPosting(db, { company: w.name, title: w.job, type: "operator", city: w.city, notes: `Sample posting · ${w.forklifts} forklifts on site` });
    if (w.comment) await db.insert(activities).values({ accountId: a.id, kind: "note", integration: "comment", summary: `Sample: ${w.comment}` });
    added++;
  }
  // Older sample warehouses were stored as fleet owners; mark them as warehouses too.
  for (const name of ["Sample Bayside Distribution Warehouse", "Sample Peninsula Cold Storage", "Sample East Bay Logistics Yard"]) {
    await db.update(accounts).set({ type: "warehouse" }).where(and(eq(accounts.name, name), eq(accounts.isSample, true)));
  }
  await db.insert(syncRuns).values({ integration: MARKER, mode: "file", ok: true, stats: { added }, finishedAt: new Date() });
  return added;
}

const MEDIUM_KIND: Record<string, "call" | "email" | "gift_basket" | "job_application"> = {
  cold_call: "call", cold_email: "email", gift_basket: "gift_basket", job_application: "job_application",
};

/**
 * Sample companies already past the first stage get a made-up outreach entry (dated by stage)
 * so they read "Last contacted …" instead of "Not contacted yet". Only touches isSample rows,
 * and only ones with no outreach logged. Real leads are never given invented history.
 */
export async function backfillSampleOutreach(db: Db): Promise<number> {
  const samples = await db.select().from(accounts).where(eq(accounts.isSample, true));
  let added = 0;
  for (const a of samples) {
    const stage = a.pipeline === "rental" ? a.rentalStage : a.pipeline === "sales" ? a.salesStage : a.stage;
    if (!stageMeansContacted(stage)) continue;
    const logged = await db
      .select({ id: activities.id })
      .from(activities)
      .where(and(eq(activities.accountId, a.id), inArray(activities.kind, OUTREACH_KIND_IDS)))
      .limit(1);
    if (logged.length) continue;
    const [person] = await db.select({ id: contacts.id }).from(contacts).where(eq(contacts.accountId, a.id)).orderBy(asc(contacts.createdAt)).limit(1);
    const kind = MEDIUM_KIND[a.outreachMedium ?? ""] ?? "call";
    const days = sampleContactDaysAgo(stage, a.name);
    await db.insert(activities).values({
      accountId: a.id,
      contactId: person?.id ?? null,
      kind,
      outcome: kind === "email" ? "replied" : "connected",
      summary: "Sample: first conversation",
      integration: "sample",
      occurredAt: new Date(Date.now() - days * 24 * 60 * 60 * 1000),
    });
    added++;
  }
  return added;
}

/** Made-up Actor Fleet rental customers, one or two per rental stage. */
export const SAMPLE_RENTALS = [
  { name: "Sample Tri-Valley Trenching", city: "Pleasanton", size: "11–50", type: "subcontractor", stage: "inquiry", temp: "hot", machines: 1, medium: "cold_call", person: "Casey Sample", role: "Owner", phone: "+14155550151", next: "Quote a 4-week excavator rental for a utility trench job" },
  { name: "Sample Peninsula Pool & Grading", city: "San Mateo", size: "1–10", type: "subcontractor", stage: "quoted", temp: "warm", machines: 1, medium: "cold_email", person: "Riley Sample", role: "Principal", phone: "+14155550152", next: "Quote sent for compact excavator, chase Friday" },
  { name: "Sample Bayline Builders", city: "San Jose", size: "51–200", type: "general_contractor", stage: "booked", temp: "hot", machines: 2, medium: "cold_call", person: "Morgan Sample", role: "Superintendent", phone: "+14155550153", next: "Delivery Mon 6:30 to the Petroni Wy site" },
  { name: "Sample North Bay Site Works", city: "Santa Rosa", size: "11–50", type: "subcontractor", stage: "on_rent", temp: "warm", machines: 1, medium: "cold_call", person: "Avery Sample", role: "Ops manager", phone: "+14155550154", next: "Week 2 of 6: check in on cycle times" },
  { name: "Sample Oakland Hills Excavation", city: "Oakland", size: "11–50", type: "subcontractor", stage: "returned", temp: "warm", machines: 1, medium: "cold_call", person: "Jamie Sample", role: "Owner", phone: "+14155550155", next: "Ask about buying hardware for their own fleet" },
] as const;

/** Replays the mock equipment-operator jobs feed once per database, so the sample postings show up. */
export async function addSampleOperatorJobs(db: Db): Promise<number> {
  const done = await db.select({ id: syncRuns.id }).from(syncRuns).where(eq(syncRuns.integration, "jobs_feed")).limit(1);
  if (done.length) return 0;
  const { mockJobsFeed } = await import("@/integrations/jobs-feed/mock");
  const { syncJobsFeed } = await import("@/integrations/jobs-feed/sync");
  return (await syncJobsFeed(db, mockJobsFeed)).added;
}

export async function addSampleRentals(db: Db): Promise<number> {
  const MARK = "sample-rentals-v1";
  const done = await db.select({ id: syncRuns.id }).from(syncRuns).where(eq(syncRuns.integration, MARK)).limit(1);
  if (done.length) return 0;
  let added = 0;
  for (const r of SAMPLE_RENTALS) {
    const exists = await db.select({ id: accounts.id }).from(accounts).where(eq(accounts.name, r.name)).limit(1);
    if (exists.length) continue;
    const [a] = await db
      .insert(accounts)
      .values({
        name: r.name, type: r.type, companySize: r.size, fleetSize: r.machines, pipeline: "rental", rentalStage: r.stage,
        stage: "contacted", source: "fleet_rental", city: r.city, temperature: r.temp, outreachMedium: r.medium, nextStep: r.next, isSample: true,
      })
      .returning({ id: accounts.id });
    await db.insert(contacts).values({ accountId: a.id, name: r.person, role: r.role, phone: r.phone, email: `${r.person.split(" ")[0].toLowerCase()}@example.com`, preferredChannel: "phone" });
    added++;
  }
  // The older sample renter belongs on the rentals board.
  await db.update(accounts).set({ pipeline: "rental", rentalStage: "quoted" }).where(and(eq(accounts.name, "Coastal Trench Co."), eq(accounts.isSample, true)));
  await db.insert(syncRuns).values({ integration: MARK, mode: "file", ok: true, stats: { added }, finishedAt: new Date() });
  return added;
}
