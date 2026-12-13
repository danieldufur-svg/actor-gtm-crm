import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { accounts, activities, contacts, syncRuns } from "@/db/schema";
import type { LeadRow } from "@/lib/leads-csv";
import { normalizePhone } from "@/lib/vcard";
import { inboundChannel, type InboundChannel } from "@/lib/inbound";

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
  for (const r of rows) {
    const existing = await db
      .select({ id: accounts.id })
      .from(accounts)
      .where(sql`lower(${accounts.name}) = lower(${r.company})`)
      .limit(1);
    if (existing[0]) {
      stats.matched++;
      continue;
    }
    const [a] = await db
      .insert(accounts)
      .values({
        name: r.company, type: r.type, source: channel ? channel.id : r.source, category: r.category, outreachMedium: r.medium,
        temperature: r.temperature ?? channel?.temperature, qualified: r.qualified ?? false, companySize: r.companySize,
        nextStep: channel?.nextStep,
        city: r.city, licenseNumber: r.licenseNumber, fleetSize: r.fleetSize,
      })
      .returning({ id: accounts.id });
    stats.created++;
    names.push(r.company);
    await db.insert(activities).values({
      accountId: a.id,
      kind: "system",
      summary: channel ? `${channel.short}: came in via ${label}` : `Imported from ${label}`,
      integration: channel?.id ?? "csv",
    });
    if (r.contactName || r.email || r.phone) {
      await db.insert(contacts).values({
        accountId: a.id,
        name: r.contactName ?? "[Unknown contact]",
        role: r.role,
        email: r.email?.toLowerCase(),
        phone: r.phone ? normalizePhone(r.phone) ?? r.phone : undefined,
        preferredChannel: r.phone ? "phone" : r.email ? "email" : undefined,
      });
      stats.contactsAdded++;
    }
    if (r.notes) await db.insert(activities).values({ accountId: a.id, kind: "note", summary: r.notes });
  }
  await db.insert(syncRuns).values({ integration: channel?.id ?? "csv", mode: "file", ok: true, stats, finishedAt: new Date() });
  return { ...stats, names };
}
