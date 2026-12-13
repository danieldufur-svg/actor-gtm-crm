"use server";

import { desc, eq } from "drizzle-orm";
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
  let csv: string;
  try {
    csv = /\.xlsx$/i.test(file.name) ? await xlsxToCsv(await file.arrayBuffer()) : await file.text();
  } catch {
    return { status: "error", message: "Couldn't read that file. Save it as .csv or .xlsx and try again." };
  }
  const { parseLeadsCsv } = await import("@/lib/leads-csv");
  const { rows, skipped, unmapped } = parseLeadsCsv(csv);
  if (rows.length === 0) return { status: "error", message: "No rows with a company name found. Is there a \"Company\" column?" };
  if (rows.length > 3000) return { status: "error", message: "Up to 3,000 rows at a time, please." };
  const { importLeads } = await import("@/integrations/leads/import");
  const stats = await importLeads(await getDb(), rows, file.name);
  refresh();
  return { status: "done", ...stats, skipped, unmapped };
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
