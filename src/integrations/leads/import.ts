import { and, eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { accounts, activities, contacts, syncRuns } from "@/db/schema";
import type { LeadRow } from "@/lib/leads-csv";
import { normalizePhone } from "@/lib/vcard";
import { inboundChannel, type InboundChannel } from "@/lib/inbound";
import { outcomeLabel, outreachKindLabel, TALKED } from "@/lib/calls";

/** "2026-12-15", "12/15/2026", "Dec 15" → a date; anything unreadable or in the future → now. */
function touchDate(v?: string, now = new Date()): Date {
  if (!v) return now;
  let d = new Date(v);
  if (Number.isNaN(d.getTime())) d = new Date(`${v} ${now.getFullYear()}`);
  return Number.isNaN(d.getTime()) || d > now ? now : d;
}

export type LeadImportStats = { created: number; matched: number; contactsAdded: number };

/**
 * Add leads from a spreadsheet. Companies already in the CRM (same name, any case) are left
 * alone, so re-importing an updated sheet only adds the new rows.
 */
export async function importLeads(
  db: Db,
  rows: LeadRow[],
  label = "spreadsheet",
  opts: { channel?: InboundChannel } = {},
): Promise<LeadImportStats & { names: string[] }> {
  const channel = opts.channel ? inboundChannel(opts.channel) : undefined;
  const stats = { created: 0, matched: 0, contactsAdded: 0 };
  const names: string[] = [];
  // A company on several rows of the same sheet (one row per person you talked to) gets each
  // person and each visit or call. Companies already in the CRM before this import are left alone.
  const thisImport = new Map<string, string>();
  for (const r of rows) {
    const key = r.company.trim().toLowerCase();
    let a: { id: string } | undefined = thisImport.has(key) ? { id: thisImport.get(key)! } : undefined;
    if (!a) {
    const existing = await db
      .select({ id: accounts.id })
      .from(accounts)
      .where(sql`lower(${accounts.name}) = lower(${r.company})`)
      .limit(1);
    if (existing[0]) {
      stats.matched++;
      continue;
    }
    [a] = await db
      .insert(accounts)
      .values({
        name: r.company, type: r.type, source: channel ? channel.id : r.source, category: r.category, outreachMedium: r.medium,
        temperature: r.temperature ?? channel?.temperature, fit: r.fit, qualified: r.qualified ?? false, companySize: r.companySize,
        nextStep: r.nextStep ?? channel?.nextStep,
        stage: r.touch && r.outcome && TALKED.has(r.outcome) ? "contacted" : "sourced",
        city: r.city, licenseNumber: r.licenseNumber, fleetSize: r.fleetSize,
      })
      .returning({ id: accounts.id });
    stats.created++;
    names.push(r.company);
    thisImport.set(key, a.id);
    await db.insert(activities).values({
      accountId: a.id,
      kind: "system",
      summary: channel ? `${channel.short}: came in via ${label}` : `Imported from ${label}`,
      integration: channel?.id ?? "csv",
    });
    } else {
      // Later row for the same company: keep the strongest signal from the sheet.
      if (r.touch && r.outcome && TALKED.has(r.outcome)) await db.update(accounts).set({ stage: "contacted" }).where(and(eq(accounts.id, a.id), eq(accounts.stage, "sourced")));
      if (r.nextStep) await db.update(accounts).set({ nextStep: r.nextStep }).where(eq(accounts.id, a.id));
    }
    let contactId: string | undefined;
    if (r.contactName || r.email || r.phone) {
      const [c] = await db.insert(contacts).values({
        accountId: a.id,
        name: r.contactName ?? "[Unknown contact]",
        role: r.role,
        email: r.email?.toLowerCase(),
        phone: r.phone ? normalizePhone(r.phone) ?? r.phone : undefined,
        preferredChannel: r.phone ? "phone" : r.email ? "email" : undefined,
      }).returning({ id: contacts.id });
      contactId = c.id;
      stats.contactsAdded++;
    }
    if (r.touch) {
      await db.insert(activities).values({
        accountId: a.id, contactId, kind: r.touch, outcome: r.outcome,
        summary: [outreachKindLabel(r.touch), outcomeLabel(r.outcome), r.contactName && `with ${r.contactName}`].filter(Boolean).join(" · "),
        integration: "csv", occurredAt: touchDate(r.touchedOn),
      });
    }
    if (r.notes) await db.insert(activities).values({ accountId: a.id, kind: "note", integration: "comment", summary: r.notes, occurredAt: r.touch ? touchDate(r.touchedOn) : undefined });
  }
  await db.insert(syncRuns).values({ integration: channel?.id ?? "csv", mode: "file", ok: true, stats, finishedAt: new Date() });
  return { ...stats, names };
}
