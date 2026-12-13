import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { accounts, activities, contacts, syncRuns } from "@/db/schema";
import { nameKey } from "@/lib/business-name";
import { fallbackCompany } from "@/lib/inbound";
import { normalizePhone } from "@/lib/vcard";

/** Campaign tags from the ad link, e.g. ?utm_source=enr&utm_campaign=dec-newsletter&utm_content=excavator-video */
export type Utm = { source?: string; medium?: string; campaign?: string; content?: string };

export type LandingSubmission = {
  name: string;
  company?: string;
  role?: string;
  email?: string;
  phone?: string;
  fleetSize?: number;
  message?: string;
  utm: Utm;
};

export type LandingResult =
  | { ok: true; accountId: string; created: boolean }
  | { ok: false; error: string };

/**
 * A demo request from the ENR ad landing page becomes a Hot lead with source "enr_ad", the
 * person as a contact, their message as a comment, and the ad it came from on the timeline.
 */
export async function submitLandingLead(db: Db, s: LandingSubmission): Promise<LandingResult> {
  const name = s.name.trim();
  const email = s.email?.trim().toLowerCase() || undefined;
  const phone = s.phone?.trim() ? normalizePhone(s.phone) ?? s.phone.trim() : undefined;
  if (!name) return { ok: false, error: "Please add your name." };
  if (!email && !phone) return { ok: false, error: "Please add an email or phone number so we can reach you." };
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "That email doesn't look right." };
  const company = s.company?.trim() || fallbackCompany(name, email) || name;

  const all = await db.select({ id: accounts.id, name: accounts.name }).from(accounts);
  let account = all.find((a) => nameKey(a.name) === nameKey(company));
  const created = !account;
  if (!account) {
    const [a] = await db
      .insert(accounts)
      .values({
        name: company,
        stage: "sourced",
        source: "enr_ad",
        temperature: "hot",
        fleetSize: s.fleetSize && s.fleetSize > 0 ? Math.min(s.fleetSize, 10_000) : null,
        outreachMedium: "cold_email",
        nextStep: "Reply to the ENR demo request within 24 hours",
      })
      .returning({ id: accounts.id, name: accounts.name });
    account = a;
  } else if (s.fleetSize && s.fleetSize > 0) {
    await db.update(accounts).set({ fleetSize: Math.min(s.fleetSize, 10_000), updatedAt: new Date() }).where(eq(accounts.id, account.id));
  }

  const existing = await db.select().from(contacts).where(eq(contacts.accountId, account.id));
  const already = existing.some((c) => (email && c.email === email) || (phone && c.phone === phone));
  if (!already) {
    await db.insert(contacts).values({
      accountId: account.id,
      name,
      role: s.role?.trim() || null,
      email: email ?? null,
      phone: phone ?? null,
      preferredChannel: phone ? "phone" : "email",
    });
  }

  const tags = [s.utm.campaign && `campaign ${s.utm.campaign}`, s.utm.content && `ad ${s.utm.content}`, s.utm.medium && `via ${s.utm.medium}`]
    .filter(Boolean)
    .join(" · ");
  await db.insert(activities).values({
    accountId: account.id,
    kind: "system",
    integration: "enr_ad",
    summary: `ENR ad → landing page demo request from ${name}${tags ? ` (${tags})` : ""}`,
  });
  if (s.message?.trim()) {
    await db.insert(activities).values({ accountId: account.id, kind: "note", integration: "comment", summary: `${name} wrote: ${s.message.trim().slice(0, 2000)}` });
  }
  await db.insert(syncRuns).values({ integration: "enr_ad", mode: "live", ok: true, stats: { created: created ? 1 : 0 }, finishedAt: new Date() });
  return { ok: true, accountId: account.id, created };
}
