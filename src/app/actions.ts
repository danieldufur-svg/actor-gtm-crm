"use server";

import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { refresh } from "next/cache";
import { getDb, schema } from "@/db";
import { syncPermits } from "@/integrations/permits/sync";
import { z } from "zod";
import { nameKey } from "@/lib/business-name";
import { isCallOutcome, isOutreachKind, OUTREACH_KINDS, outcomeLabel, stageAfterCall } from "@/lib/calls";
import { normalizePhone } from "@/lib/vcard";
import type { Stage } from "@/db/schema";
import { addJobPosting } from "@/integrations/jobs/add";

const MIN_INTERVAL_MS = 5 * 60_000;

/**
 * "Sync now" on the dashboard. No login exists yet (prototype), so this is throttled:
 * a public POST can't make the app hammer the city APIs.
 */
export async function syncPermitsNow(): Promise<void> {
  const db = await getDb();
  const [last] = await db
    .select({ at: schema.syncRuns.startedAt })
    .from(schema.syncRuns)
    .where(eq(schema.syncRuns.integration, "permits"))
    .orderBy(desc(schema.syncRuns.startedAt))
    .limit(1);
  if (last && Date.now() - last.at.getTime() < MIN_INTERVAL_MS) {
    refresh();
    return;
  }
  await syncPermits(db);
  refresh();
}

/** "Pull operator jobs" on the Job openings page: the equipment-operator jobs feed (mock unless configured). */
export async function syncJobsFeedNow(): Promise<void> {
  const { jobsFeed } = await import("@/integrations/jobs-feed");
  const { syncJobsFeed } = await import("@/integrations/jobs-feed/sync");
  await syncJobsFeed(await getDb(), jobsFeed());
  refresh();
}

const callForm = z.object({
  contactId: z.string().uuid(),
  kind: z.string().refine(isOutreachKind, "Pick call, email or gift basket").optional().default("call"),
  outcome: z.string().refine(isCallOutcome, "Pick an outcome"),
  notes: z.string().trim().max(2000).optional().default(""),
  nextStep: z.string().trim().max(300).optional().default(""),
});

/**
 * Log outreach (call, cold email or gift basket) to a person; hearing back for the first
 * time moves the account to Contacted.
 */
export async function logCall(formData: FormData): Promise<void> {
  const f = callForm.parse(Object.fromEntries(formData));
  const db = await getDb();
  const [contact] = await db.select().from(schema.contacts).where(eq(schema.contacts.id, f.contactId)).limit(1);
  if (!contact) throw new Error("Contact not found");
  const [account] = await db.select().from(schema.accounts).where(eq(schema.accounts.id, contact.accountId)).limit(1);
  const outcome = f.outcome as Parameters<typeof stageAfterCall>[1];
  const kind = OUTREACH_KINDS.find((k) => k.id === f.kind)!;

  await db.insert(schema.activities).values({
    accountId: contact.accountId,
    contactId: contact.id,
    kind: kind.id,
    outcome,
    integration: "manual",
    summary: f.notes || `${kind.label} · ${outcomeLabel(outcome)}: ${contact.name}`,
  });
  await db
    .update(schema.accounts)
    .set({
      stage: stageAfterCall(account.stage, outcome) as Stage,
      outreachMedium: account.outreachMedium ?? kind.medium,
      ...(f.nextStep ? { nextStep: f.nextStep } : {}),
      updatedAt: new Date(),
    })
    .where(eq(schema.accounts.id, account.id));
  refresh();
}

const contactForm = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  accountId: z.string().uuid().optional(),
  company: z.string().trim().max(200).optional().default(""),
  role: z.string().trim().max(200).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  email: z.string().trim().max(200).optional().default(""),
});

/** Add a person; attaches to the company if it exists (by normalised name), else creates it as Sourced. */
export async function addContact(formData: FormData): Promise<void> {
  const f = contactForm.parse(Object.fromEntries(formData));
  const db = await getDb();
  const accts = await db.select({ id: schema.accounts.id, name: schema.accounts.name }).from(schema.accounts);
  let accountId = f.accountId && accts.some((a) => a.id === f.accountId) ? f.accountId : accts.find((a) => nameKey(a.name) === nameKey(f.company))?.id;
  if (!accountId) {
    if (!f.company) throw new Error("Company is required");
    const [a] = await db
      .insert(schema.accounts)
      .values({ name: f.company, stage: "sourced", source: "manual_import", outreachMedium: "cold_call" })
      .returning({ id: schema.accounts.id });
    accountId = a.id;
  }
  await db.insert(schema.contacts).values({
    accountId,
    name: f.name,
    role: f.role || null,
    phone: f.phone ? normalizePhone(f.phone) ?? f.phone : null,
    email: f.email ? f.email.toLowerCase() : null,
    preferredChannel: f.phone ? "phone" : f.email ? "email" : null,
  });
  refresh();
}

const jobForm = z.object({
  company: z.string().trim().min(1).max(200),
  title: z.string().trim().min(1).max(200),
  type: z.string().optional().default(""),
  city: z.string().trim().max(100).optional().default(""),
  url: z.string().trim().max(1000).optional().default(""),
  postedOn: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).optional().default(""),
  notes: z.string().trim().max(2000).optional().default(""),
});

/** Log a job opening you found; creates the company as a Sourced lead if it's new. */
export async function addJobPostingAction(formData: FormData): Promise<void> {
  const f = jobForm.parse(Object.fromEntries(formData));
  const url = f.url && /^https?:\/\//i.test(f.url) ? f.url : "";
  const res = await addJobPosting(await getDb(), { ...f, url, postedOn: f.postedOn || null });
  if (res.status === "skipped") throw new Error(res.reason);
  refresh();
}

export type ImportResult =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "done"; created: number; matched: number; contactsAdded: number; skipped: { line: number; reason: string }[]; unmapped: string[]; names: string[] };

/** Upload a lead spreadsheet (.csv or .xlsx) from the Import page. */
export async function importLeadsAction(_prev: ImportResult, formData: FormData): Promise<ImportResult> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { status: "error", message: "Choose a .csv or .xlsx file first." };
  if (file.size > 900_000) return { status: "error", message: "That file is over 900 KB. Split it into smaller files." };
  const { isInboundChannel } = await import("@/lib/inbound");
  const channelRaw = String(formData.get("channel") ?? "");
  const channel = isInboundChannel(channelRaw) ? channelRaw : undefined;
  let csv: string;
  try {
    const buf = await file.arrayBuffer();
    csv = /\.xlsx$/i.test(file.name) ? await xlsxToCsv(buf) : decodeText(buf);
  } catch {
    return { status: "error", message: "Couldn't read that file. Save it as .csv or .xlsx and try again." };
  }
  const { parseLeadsCsv } = await import("@/lib/leads-csv");
  const { rows, skipped, unmapped } = parseLeadsCsv(csv, { inbound: !!channel });
  if (rows.length === 0) return { status: "error", message: "No rows with a company name found. Is there a \"Company\" column?" };
  if (rows.length > 3000) return { status: "error", message: "Up to 3,000 rows at a time, please." };
  const { importLeads } = await import("@/integrations/leads/import");
  const stats = await importLeads(await getDb(), rows, file.name, { channel });
  refresh();
  return { status: "done", ...stats, skipped, unmapped };
}

/** Meta's lead exports are often UTF-16 with a byte-order mark; everything else is UTF-8. */
function decodeText(buf: ArrayBuffer): string {
  const b = new Uint8Array(buf);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(buf);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(buf);
  return new TextDecoder("utf-8").decode(buf);
}

async function xlsxToCsv(buf: ArrayBuffer): Promise<string> {
  const ExcelJS = (await import("exceljs")).default;
  const Papa = (await import("papaparse")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const ws = wb.worksheets[0];
  const out: string[][] = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    const cells: string[] = [];
    for (let i = 1; i <= ws.columnCount; i++) cells.push(row.getCell(i).text ?? "");
    out.push(cells);
  });
  return Papa.unparse(out);
}

export type MoveResult = { ok: true; message: string } | { ok: false; message: string };

/** Drag-and-drop or "Move to" on the pipeline board. Installed and Live stay automatic. */
export async function moveStage(accountId: string, to: string): Promise<MoveResult> {
  const { canMoveTo, STAGE_LABEL, STAGE_ORDER } = await import("@/lib/pipeline");
  if (!z.string().uuid().safeParse(accountId).success || !STAGE_ORDER.includes(to as Stage)) {
    return { ok: false, message: "That move isn't valid." };
  }
  const db = await getDb();
  const [account] = await db.select().from(schema.accounts).where(eq(schema.accounts.id, accountId)).limit(1);
  if (!account) return { ok: false, message: "Company not found." };
  const machineIds = (await db.select({ id: schema.machines.id }).from(schema.machines).where(eq(schema.machines.accountId, accountId))).map((m) => m.id);
  const deployed = machineIds.length
    ? (await db.select({ id: schema.deployments.id }).from(schema.deployments).where(inArray(schema.deployments.machineId, machineIds)).limit(1)).length > 0
    : false;
  const check = canMoveTo(account.stage, to as Stage, deployed);
  if (!check.ok) return { ok: false, message: check.reason };

  await db.update(schema.accounts).set({ stage: to as Stage, updatedAt: new Date() }).where(eq(schema.accounts.id, accountId));
  await db.insert(schema.activities).values({
    accountId,
    kind: "system", // bookkeeping: doesn't reset the "quiet" clock, only real outreach does
    integration: "pipeline",
    summary: `Stage moved: ${STAGE_LABEL[account.stage]} → ${STAGE_LABEL[to as Stage]}`,
  });
  refresh();
  return { ok: true, message: `${account.name} → ${STAGE_LABEL[to as Stage]}` };
}

const uuid = z.string().uuid();

/** Hot / Warm / Cold on a lead (null clears it). */
export async function setTemperature(accountId: string, temperature: string | null): Promise<void> {
  const { isTemperature } = await import("@/lib/outreach");
  if (!uuid.safeParse(accountId).success || (temperature !== null && !isTemperature(temperature))) return;
  const db = await getDb();
  await db.update(schema.accounts).set({ temperature, updatedAt: new Date() }).where(eq(schema.accounts.id, accountId));
  refresh();
}

/** The qualified checkbox next to a lead's name. */
export async function setQualified(accountId: string, qualified: boolean): Promise<void> {
  if (!uuid.safeParse(accountId).success || typeof qualified !== "boolean") return;
  const db = await getDb();
  const [a] = await db
    .update(schema.accounts)
    .set({ qualified, updatedAt: new Date() })
    .where(eq(schema.accounts.id, accountId))
    .returning({ id: schema.accounts.id });
  if (a) {
    await db.insert(schema.activities).values({ accountId, kind: "system", integration: "pipeline", summary: qualified ? "Marked qualified" : "Marked not qualified" });
  }
  refresh();
}

/** A comment on a company: your own notes, shown on its page and (latest) on its card. */
export async function addComment(formData: FormData): Promise<void> {
  const accountId = String(formData.get("accountId") ?? "");
  const text = String(formData.get("comment") ?? "").trim().slice(0, 4000);
  if (!uuid.safeParse(accountId).success || !text) return;
  const db = await getDb();
  await db.insert(schema.activities).values({ accountId, kind: "note", integration: "comment", summary: text });
  refresh();
}

export type NewLeadResult = { status: "idle" } | { status: "error"; message: string } | { status: "done"; accountId: string; message: string };

const leadForm = z.object({
  company: z.string().trim().min(1, "Company is required").max(200),
  contact: z.string().trim().max(200).optional().default(""),
  role: z.string().trim().max(200).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  email: z.string().trim().max(200).optional().default(""),
  city: z.string().trim().max(100).optional().default(""),
  temperature: z.string().optional().default(""),
  qualified: z.string().optional(),
  category: z.string().optional().default(""),
  medium: z.string().optional().default(""),
  comment: z.string().trim().max(4000).optional().default(""),
  source: z.enum(["manual_import", "website_demo", "instagram_ad", "enr_ad", "walk_up", "referral", "dealer_network"]).optional().default("manual_import"),
  type: z.string().optional().default(""),
  size: z.string().optional().default(""),
  pipeline: z.enum(["demo", "rental", "sales"]).optional().default("demo"),
});

/** "+ New lead": a company and the person to reach there, in one step. */
export async function createLead(_prev: NewLeadResult, formData: FormData): Promise<NewLeadResult> {
  const parsed = leadForm.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Check the form" };
  const f = parsed.data;
  const { isTemperature, PROSPECT_CATEGORIES, CONTACT_MEDIUMS, isCompanySize, isCompanyType } = await import("@/lib/outreach");
  const ctype = isCompanyType(f.type) ? f.type : null;
  const csize = isCompanySize(f.size) ? f.size : null;
  const temperature = isTemperature(f.temperature) ? f.temperature : null;
  const category = PROSPECT_CATEGORIES.some((c) => c.id === f.category) ? f.category : null;
  const medium = CONTACT_MEDIUMS.some((m) => m.id === f.medium) ? f.medium : null;
  const qualified = f.qualified === "on";

  const db = await getDb();
  const all = await db.select({ id: schema.accounts.id, name: schema.accounts.name }).from(schema.accounts);
  let account = all.find((a) => nameKey(a.name) === nameKey(f.company));
  let created = false;
  if (account) {
    // Existing company: keep its stage; update what you just told us.
    await db
      .update(schema.accounts)
      .set({ ...(temperature ? { temperature } : {}), ...(qualified ? { qualified } : {}), ...(category ? { category } : {}), ...(medium ? { outreachMedium: medium } : {}), ...(ctype ? { type: ctype } : {}), ...(csize ? { companySize: csize } : {}), updatedAt: new Date() })
      .where(eq(schema.accounts.id, account.id));
  } else {
    const [a] = await db
      .insert(schema.accounts)
      .values({ name: f.company, stage: "sourced", source: f.source, city: f.city || null, temperature, qualified, category, outreachMedium: medium, type: ctype ?? "contractor", companySize: csize, pipeline: f.pipeline })
      .returning({ id: schema.accounts.id, name: schema.accounts.name });
    account = a;
    created = true;
    await db.insert(schema.activities).values({ accountId: a.id, kind: "system", integration: "manual", summary: "Lead added by hand" });
  }
  if (f.contact || f.phone || f.email) {
    await db.insert(schema.contacts).values({
      accountId: account.id,
      name: f.contact || "[Unknown contact]",
      role: f.role || null,
      phone: f.phone ? normalizePhone(f.phone) ?? f.phone : null,
      email: f.email ? f.email.toLowerCase() : null,
      preferredChannel: f.phone ? "phone" : f.email ? "email" : null,
    });
  }
  if (f.comment) await db.insert(schema.activities).values({ accountId: account.id, kind: "note", integration: "comment", summary: f.comment });
  refresh();
  return {
    status: "done",
    accountId: account.id,
    message: created ? `${f.company} added to Sourced${f.contact ? ` with ${f.contact}` : ""}` : `${account.name} was already here: ${f.contact ? `added ${f.contact} and ` : ""}updated it`,
  };
}

export type LandingFormState = { status: "idle" } | { status: "error"; message: string } | { status: "done"; name: string };

const landingForm = z.object({
  name: z.string().trim().max(200).default(""),
  company: z.string().trim().max(200).optional().default(""),
  role: z.string().trim().max(200).optional().default(""),
  email: z.string().trim().max(200).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  fleet: z.string().trim().max(10).optional().default(""),
  message: z.string().trim().max(2000).optional().default(""),
  utm_source: z.string().max(100).optional().default(""),
  utm_medium: z.string().max(100).optional().default(""),
  utm_campaign: z.string().max(100).optional().default(""),
  utm_content: z.string().max(100).optional().default(""),
  website: z.string().optional().default(""), // honeypot: people never fill it, bots do
});

/** The ENR ad landing page's demo-request form. */
export async function submitEnrLanding(_prev: LandingFormState, formData: FormData): Promise<LandingFormState> {
  const parsed = landingForm.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: "Please check the form and try again." };
  const f = parsed.data;
  const { landingPageEnabled } = await import("@/lib/session");
  if (!landingPageEnabled()) return { status: "error", message: "This prototype page is switched off." };
  if (f.website) return { status: "done", name: f.name }; // quietly drop bot submissions
  const fleet = Number.parseInt(f.fleet, 10);
  const { submitLandingLead } = await import("@/integrations/landing/submit");
  const res = await submitLandingLead(await getDb(), {
    name: f.name,
    company: f.company,
    role: f.role,
    email: f.email,
    phone: f.phone,
    fleetSize: Number.isFinite(fleet) ? fleet : undefined,
    message: f.message,
    utm: { source: f.utm_source || "enr", medium: f.utm_medium, campaign: f.utm_campaign, content: f.utm_content },
  });
  if (!res.ok) return { status: "error", message: res.error };
  refresh();
  return { status: "done", name: f.name };
}

/** Company type (GC, subcontractor, warehouse...) and size band, from the company page. */
export async function setCompanyProfile(accountId: string, field: "type" | "size", value: string): Promise<void> {
  const { isCompanySize, isCompanyType } = await import("@/lib/outreach");
  if (!uuid.safeParse(accountId).success) return;
  const db = await getDb();
  if (field === "type" && isCompanyType(value)) {
    await db.update(schema.accounts).set({ type: value, updatedAt: new Date() }).where(eq(schema.accounts.id, accountId));
  } else if (field === "size" && (value === "" || isCompanySize(value))) {
    await db.update(schema.accounts).set({ companySize: value || null, updatedAt: new Date() }).where(eq(schema.accounts.id, accountId));
  } else return;
  refresh();
}

/** Machine rental pipeline board: drag or "Move to" between Inquiry, Quote sent, Booked, On rent and Returned. */
export async function moveRentalStage(accountId: string, to: string): Promise<MoveResult> {
  const { isRentalStage, rentalStageLabel } = await import("@/lib/rentals");
  if (!uuid.safeParse(accountId).success || !isRentalStage(to)) return { ok: false, message: "That move isn't valid." };
  const db = await getDb();
  const [account] = await db.select().from(schema.accounts).where(eq(schema.accounts.id, accountId)).limit(1);
  if (!account) return { ok: false, message: "Company not found." };
  if (account.rentalStage === to) return { ok: false, message: "Already in that stage" };
  await db.update(schema.accounts).set({ rentalStage: to, updatedAt: new Date() }).where(eq(schema.accounts.id, accountId));
  await db.insert(schema.activities).values({
    accountId, kind: "system", integration: "pipeline",
    summary: `Rental stage moved: ${rentalStageLabel(account.rentalStage)} → ${rentalStageLabel(to)}`,
  });
  refresh();
  return { ok: true, message: `${account.name} → ${rentalStageLabel(to)}` };
}

/** Sales pipeline board: drag or "Move to" between Prospect, Qualified, Proposal sent, Negotiation, Won and Lost. */
export async function moveSalesStage(accountId: string, to: string): Promise<MoveResult> {
  const { isStageOf, stageLabelOf } = await import("@/lib/rentals");
  if (!uuid.safeParse(accountId).success || !isStageOf("sales", to)) return { ok: false, message: "That move isn't valid." };
  const db = await getDb();
  const [account] = await db.select().from(schema.accounts).where(eq(schema.accounts.id, accountId)).limit(1);
  if (!account) return { ok: false, message: "Company not found." };
  if (account.salesStage === to) return { ok: false, message: "Already in that stage" };
  await db.update(schema.accounts).set({ salesStage: to, updatedAt: new Date() }).where(eq(schema.accounts.id, accountId));
  await db.insert(schema.activities).values({
    accountId, kind: "system", integration: "pipeline",
    summary: `Sales stage moved: ${stageLabelOf("sales", account.salesStage)} → ${stageLabelOf("sales", to)}`,
  });
  refresh();
  return { ok: true, message: `${account.name} → ${stageLabelOf("sales", to)}` };
}

/** Which pipeline a company sits in: Demos pipeline or Machine rental pipeline. */
export async function setPipeline(accountId: string, pipeline: string): Promise<void> {
  const { isPipeline, pipelineLabel } = await import("@/lib/rentals");
  if (!uuid.safeParse(accountId).success || !isPipeline(pipeline)) return;
  const db = await getDb();
  const [account] = await db.select({ pipeline: schema.accounts.pipeline }).from(schema.accounts).where(eq(schema.accounts.id, accountId)).limit(1);
  if (!account || account.pipeline === pipeline) return;
  await db.update(schema.accounts).set({ pipeline, updatedAt: new Date() }).where(eq(schema.accounts.id, accountId));
  await db.insert(schema.activities).values({
    accountId, kind: "system", integration: "pipeline",
    summary: `Moved to the ${pipelineLabel(pipeline)}`,
  });
  refresh();
}

/** One answer on the qualification checklist: "yes", "no", or "" to clear it. */
export async function setQualificationAnswer(accountId: string, criterion: string, answer: string): Promise<void> {
  const { isCriterion, toQualification } = await import("@/lib/qualification");
  if (!uuid.safeParse(accountId).success || !isCriterion(criterion) || !["yes", "no", ""].includes(answer)) return;
  const db = await getDb();
  const [account] = await db.select({ q: schema.accounts.qualification }).from(schema.accounts).where(eq(schema.accounts.id, accountId)).limit(1);
  if (!account) return;
  const q = toQualification(account.q);
  if (answer) q[criterion] = answer as "yes" | "no";
  else delete q[criterion];
  await db.update(schema.accounts).set({ qualification: q, updatedAt: new Date() }).where(eq(schema.accounts.id, accountId));
  refresh();
}

/** Fit tag (Good fit / Fine / Poor fit), from cards or the company page. "" clears it. */
export async function setFit(accountId: string, value: string): Promise<void> {
  const { isFit } = await import("@/lib/outreach");
  if (!uuid.safeParse(accountId).success || !(value === "" || isFit(value))) return;
  const db = await getDb();
  await db.update(schema.accounts).set({ fit: value || null, updatedAt: new Date() }).where(eq(schema.accounts.id, accountId));
  refresh();
}

/** "Remove sample companies" on the Import page: deletes the made-up companies from one pipeline. */
export async function removeSamplesAction(formData: FormData): Promise<void> {
  const p = formData.get("pipeline");
  const pipeline = p === "rental" || p === "sales" ? p : "demo";
  const { removeSampleCompanies } = await import("@/integrations/samples/remove");
  await removeSampleCompanies(await getDb(), pipeline);
  refresh();
}

/** Remove a person. Their past calls and visits stay on the company's timeline, just no longer linked to them. */
export async function removeContact(contactId: string): Promise<void> {
  if (!uuid.safeParse(contactId).success) return;
  const db = await getDb();
  const [c] = await db.delete(schema.contacts).where(eq(schema.contacts.id, contactId)).returning({ name: schema.contacts.name, accountId: schema.contacts.accountId });
  if (c) await db.insert(schema.activities).values({ accountId: c.accountId, kind: "system", integration: "contacts", summary: `Removed contact: ${c.name}` });
  refresh();
}

const machineForm = z.object({
  accountId: uuid,
  kind: z.string().trim().max(40).optional().default(""),
  make: z.string().trim().min(1).max(60),
  model: z.string().trim().max(60).optional().default(""),
  serial: z.string().trim().max(60).optional().default(""),
  hours: z.string().trim().max(10).optional().default(""),
  year: z.string().trim().max(4).optional().default(""),
  quantity: z.coerce.number().int().min(1).max(50).optional().default(1),
});

/** Add one or more of the same machine to a company (company page → + Add machine). */
export async function addMachine(formData: FormData): Promise<void> {
  const f = machineForm.parse(Object.fromEntries(formData));
  const db = await getDb();
  const hours = f.hours ? Number.parseInt(f.hours.replace(/[^\d]/g, ""), 10) : NaN;
  const yr = Number.parseInt(f.year, 10);
  const row = {
    accountId: f.accountId, make: f.make, model: f.model || "", kind: f.kind || null,
    year: yr >= 1950 && yr <= new Date().getFullYear() + 1 ? yr : null,
    serial: f.quantity === 1 ? f.serial || null : null, hourMeter: Number.isFinite(hours) ? hours : null,
  };
  await db.insert(schema.machines).values(Array.from({ length: f.quantity }, () => row));
  const what = [row.year, f.make, f.model, f.kind && `(${f.kind.toLowerCase()})`].filter(Boolean).join(" ");
  await db.insert(schema.activities).values({ accountId: f.accountId, kind: "system", integration: "machines", summary: `Added ${f.quantity > 1 ? `${f.quantity} × ` : ""}${what}` });
  refresh();
}

/** Remove a machine (and its deployment record, if any). */
export async function removeMachine(machineId: string): Promise<void> {
  if (!uuid.safeParse(machineId).success) return;
  const db = await getDb();
  const [m] = await db.delete(schema.machines).where(eq(schema.machines.id, machineId)).returning({ accountId: schema.machines.accountId, make: schema.machines.make, model: schema.machines.model });
  if (m) await db.insert(schema.activities).values({ accountId: m.accountId, kind: "system", integration: "machines", summary: `Removed machine: ${m.make} ${m.model}`.trim() });
  refresh();
}

/** "Paste a list" under + Add machine: one machine per line. */
export async function addMachinesBulk(formData: FormData): Promise<void> {
  const accountId = String(formData.get("accountId") ?? "");
  const text = String(formData.get("list") ?? "").slice(0, 20000);
  if (!uuid.safeParse(accountId).success || !text.trim()) return;
  const { parseMachineLines } = await import("@/lib/qualification");
  const items = parseMachineLines(text).slice(0, 300);
  if (!items.length) return;
  const db = await getDb();
  await db.insert(schema.machines).values(items.flatMap((m) => Array.from({ length: m.quantity }, () => ({ accountId, make: m.make, model: m.model, kind: m.kind }))));
  const total = items.reduce((n, m) => n + m.quantity, 0);
  await db.insert(schema.activities).values({ accountId, kind: "system", integration: "machines", summary: `Added ${total} machines from a pasted list` });
  refresh();
}

export type EnrImportResult =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "done"; read: number; kept: number; leadsCreated: number; labelled: number };

/** ENR Top 400 page: upload the list (.csv / .xlsx) or paste it; petroleum + telecom firms land on the Demos pipeline. */
export async function importEnrAction(_prev: EnrImportResult, formData: FormData): Promise<EnrImportResult> {
  const file = formData.get("file");
  const pasted = String(formData.get("csv") ?? "");
  let csv = pasted;
  if (file instanceof File && file.size > 0) {
    if (file.size > 900_000) return { status: "error", message: "That file is over 900 KB." };
    try {
      const buf = await file.arrayBuffer();
      csv = /\.xlsx$/i.test(file.name) ? await xlsxToCsv(buf) : decodeText(buf);
    } catch {
      return { status: "error", message: "Couldn't read that file. Save it as .csv or .xlsx and try again." };
    }
  }
  if (!csv.trim()) return { status: "error", message: "Choose the spreadsheet first." };
  const { parseEnrCsv } = await import("@/lib/enr");
  const { rows } = parseEnrCsv(csv);
  if (rows.length === 0) return { status: "error", message: "No rows found. The sheet needs rank, firm, industrial_petroleum and telecom columns." };
  const year = Number(formData.get("year")) || 2026;
  const { importEnrFirms } = await import("@/integrations/enr/import");
  const stats = await importEnrFirms(await getDb(), rows, year);
  refresh();
  return { status: "done", ...stats };
}

/** Delete a company for good: its people, machines and timeline go with it. Then back to its pipeline. */
export async function deleteCompany(accountId: string): Promise<void> {
  if (!uuid.safeParse(accountId).success) return;
  const db = await getDb();
  const [a] = await db.delete(schema.accounts).where(eq(schema.accounts.id, accountId)).returning({ pipeline: schema.accounts.pipeline });
  const { PIPELINES } = await import("@/lib/rentals");
  const { redirect } = await import("next/navigation");
  redirect(PIPELINES.find((p) => p.id === a?.pipeline)?.href ?? "/");
}

// ── Automations, Outbox, Enrichment ─────────────────────────────────────────

/** Automations page: write any due emails into the Outbox now (the daily cron does the same). */
export async function runAutomationsNow(): Promise<void> {
  const { runAutomations } = await import("@/integrations/automations/run");
  await runAutomations(await getDb());
  refresh();
}

export async function setRuleEnabled(rule: string, on: boolean): Promise<void> {
  const { isRuleId } = await import("@/lib/automations");
  if (!isRuleId(rule)) return;
  const { getAutomationSettings, saveAutomationSettings } = await import("@/integrations/automations/run");
  const db = await getDb();
  const s = await getAutomationSettings(db);
  const enabled = new Set(s.enabled);
  if (on) enabled.add(rule);
  else enabled.delete(rule);
  await saveAutomationSettings(db, { ...s, enabled: [...enabled] });
  refresh();
}

export async function setSenderName(formData: FormData): Promise<void> {
  const name = String(formData.get("sender") ?? "").trim().slice(0, 60);
  if (!name) return;
  const { getAutomationSettings, saveAutomationSettings } = await import("@/integrations/automations/run");
  const db = await getDb();
  await saveAutomationSettings(db, { ...(await getAutomationSettings(db)), sender: name });
  refresh();
}

/** You sent it from Gmail: mark it sent and log the email on the company's timeline. */
export async function markDraftSent(draftId: string): Promise<void> {
  if (!uuid.safeParse(draftId).success) return;
  const db = await getDb();
  const [d] = await db.update(schema.emailDrafts).set({ status: "sent", sentAt: new Date(), updatedAt: new Date() }).where(eq(schema.emailDrafts.id, draftId)).returning();
  if (!d) return;
  await db.insert(schema.activities).values({ accountId: d.accountId, contactId: d.contactId, kind: "email", outcome: "sent", integration: "outbox", summary: `Emailed: ${d.subject}`, details: { sequence: d.sequenceId, step: d.step } });
  await db.update(schema.accounts).set({ outreachMedium: "cold_email", updatedAt: new Date() }).where(and(eq(schema.accounts.id, d.accountId), isNull(schema.accounts.outreachMedium)));
  refresh();
}

export async function skipDraft(draftId: string): Promise<void> {
  if (!uuid.safeParse(draftId).success) return;
  const db = await getDb();
  await db.update(schema.emailDrafts).set({ status: "skipped", updatedAt: new Date() }).where(eq(schema.emailDrafts.id, draftId));
  refresh();
}

const draftEdit = z.object({ id: uuid, to: z.string().trim().max(200).optional().default(""), subject: z.string().trim().min(1).max(300), body: z.string().trim().min(1).max(8000) });

export async function saveDraft(formData: FormData): Promise<void> {
  const f = draftEdit.safeParse(Object.fromEntries(formData));
  if (!f.success) return;
  const db = await getDb();
  await db.update(schema.emailDrafts).set({ toEmail: f.data.to || null, subject: f.data.subject, body: f.data.body, updatedAt: new Date() }).where(eq(schema.emailDrafts.id, f.data.id));
  refresh();
}

/** Enrich page: fill one column for every company (or the ones passed). */
export async function runEnrichColumnAction(field: string): Promise<void> {
  const { isEnrichField } = await import("@/lib/enrich");
  if (!isEnrichField(field)) return;
  const { runEnrichColumn } = await import("@/integrations/enrich");
  await runEnrichColumn(await getDb(), field);
  refresh();
}

/** ENR page: move every ENR Top 400 lead still on the Demos pipeline to the Sales pipeline (as Prospect). */
export async function moveEnrToSales(): Promise<void> {
  const db = await getDb();
  const moved = await db
    .update(schema.accounts)
    .set({ pipeline: "sales", salesStage: "prospect", updatedAt: new Date() })
    .where(and(eq(schema.accounts.source, "enr_top_400"), eq(schema.accounts.pipeline, "demo")))
    .returning({ id: schema.accounts.id });
  if (moved.length) await db.insert(schema.activities).values(moved.map((m) => ({ accountId: m.id, kind: "system" as const, integration: "enr_top_400", summary: "Moved to the Sales pipeline" })));
  refresh();
}
