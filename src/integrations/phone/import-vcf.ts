import type { Db } from "@/db/client";
import { accounts, activities, contacts, syncRuns } from "@/db/schema";
import { displayName, nameKey } from "@/lib/business-name";
import type { PhoneContact } from "@/lib/vcard";

export type VcfImportStats = {
  cards: number;
  skippedPersonal: number;
  contactsAdded: number;
  contactsAlreadyThere: number;
  accountsCreated: number;
};

export type VcfDecision =
  | { action: "add"; contact: PhoneContact; accountId: string; accountName: string }
  | { action: "create"; contact: PhoneContact; company: string }
  | { action: "skip"; contact: PhoneContact; why: "personal" | "duplicate" };

/**
 * Decide what to do with each phone contact. Only business contacts come in:
 * a card needs a company (ORG) or a phone/email that already belongs to a CRM contact.
 * Everyone else (family, friends, the dentist) is skipped and never stored.
 */
export async function planVcfImport(db: Db, cards: PhoneContact[], opts: { createAccounts?: boolean } = {}): Promise<VcfDecision[]> {
  const accts = await db.select({ id: accounts.id, name: accounts.name }).from(accounts);
  const byName = new Map(accts.map((a) => [nameKey(a.name), a]));
  const existing = await db.select({ accountId: contacts.accountId, phone: contacts.phone, email: contacts.email, name: contacts.name }).from(contacts);
  const accountByPhone = new Map(existing.filter((c) => c.phone).map((c) => [c.phone!, c.accountId]));
  const accountByEmail = new Map(existing.filter((c) => c.email).map((c) => [c.email!.toLowerCase(), c.accountId]));
  const known = new Set(existing.flatMap((c) => [c.phone, c.email?.toLowerCase(), `${c.accountId}:${c.name.toLowerCase()}`].filter(Boolean) as string[]));
  const nameOf = new Map(accts.map((a) => [a.id, a.name]));

  return cards.map((c): VcfDecision => {
    const viaContact = c.phones.map((p) => accountByPhone.get(p)).find(Boolean) ?? c.emails.map((e) => accountByEmail.get(e)).find(Boolean);
    const viaOrg = c.org ? byName.get(nameKey(c.org))?.id : undefined;
    const accountId = viaOrg ?? viaContact;

    if (accountId) {
      const dup = c.phones.some((p) => known.has(p)) || c.emails.some((e) => known.has(e)) || known.has(`${accountId}:${c.name.toLowerCase()}`);
      return dup ? { action: "skip", contact: c, why: "duplicate" } : { action: "add", contact: c, accountId, accountName: nameOf.get(accountId)! };
    }
    if (c.org && opts.createAccounts !== false) return { action: "create", contact: c, company: displayName(c.org) };
    return { action: "skip", contact: c, why: "personal" };
  });
}

export async function applyVcfImport(db: Db, plan: VcfDecision[]): Promise<VcfImportStats> {
  const stats: VcfImportStats = { cards: plan.length, skippedPersonal: 0, contactsAdded: 0, contactsAlreadyThere: 0, accountsCreated: 0 };
  const created = new Map<string, string>(); // company key -> account id (several people at one company)

  for (const d of plan) {
    if (d.action === "skip") {
      if (d.why === "personal") stats.skippedPersonal++;
      else stats.contactsAlreadyThere++;
      continue;
    }
    let accountId: string;
    if (d.action === "create") {
      const key = nameKey(d.company);
      if (created.has(key)) accountId = created.get(key)!;
      else {
        const [a] = await db
          .insert(accounts)
          .values({ name: d.company, stage: "sourced", source: "manual_import", outreachMedium: "cold_call", nextStep: "From phone contacts: qualify" })
          .returning({ id: accounts.id });
        accountId = a.id;
        created.set(key, accountId);
        stats.accountsCreated++;
        await db.insert(activities).values({ accountId, kind: "system", integration: "phone", summary: "Account created from phone contacts" });
      }
    } else accountId = d.accountId;

    await db.insert(contacts).values({
      accountId,
      name: d.contact.name,
      role: d.contact.title,
      phone: d.contact.phones[0] ?? null,
      email: d.contact.emails[0] ?? null,
      preferredChannel: d.contact.phones.length ? "phone" : d.contact.emails.length ? "email" : null,
    });
    stats.contactsAdded++;
  }
  await db.insert(syncRuns).values({ integration: "phone", mode: "file", ok: true, stats, finishedAt: new Date() });
  return stats;
}
