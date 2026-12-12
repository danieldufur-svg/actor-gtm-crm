import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { accounts, activities, licenses, syncRuns } from "@/db/schema";
import { displayName, nameKey } from "@/lib/business-name";
import { heavyEquipmentScore, type CslbLicense } from "@/lib/cslb";
import { enrichAccountsFromLicenses } from "@/integrations/permits/sync";

export type CslbImportStats = {
  licenses: number;
  heavy: number;
  accountsEnriched: number;
  leadsCreated: number;
};

/**
 * Store a CSLB list, enrich accounts that carry a license number, and optionally turn
 * heavy-equipment licenses (A, C-12, C-34, ...) into sourced leads.
 */
export async function importCslbLicenses(
  db: Db,
  list: CslbLicense[],
  opts: { asLeads?: boolean; minHeavyScore?: number } = {},
): Promise<CslbImportStats> {
  const started = new Date();
  const stats: CslbImportStats = { licenses: 0, heavy: 0, accountsEnriched: 0, leadsCreated: 0 };
  const minHeavy = opts.minHeavyScore ?? 35;

  for (const l of list) {
    const { score } = heavyEquipmentScore(l.classifications);
    if (score >= minHeavy) stats.heavy++;
    const row = { ...l, heavyScore: score };
    await db.insert(licenses).values(row).onConflictDoUpdate({ target: licenses.licenseNumber, set: { ...row, updatedAt: new Date() } });
    stats.licenses++;
  }

  // Accounts known by name but missing a license number: link them when the name matches exactly once.
  const unlicensed = await db.select({ id: accounts.id, name: accounts.name }).from(accounts).where(sql`${accounts.licenseNumber} is null`);
  const byKey = new Map<string, CslbLicense[]>();
  for (const l of list) byKey.set(nameKey(l.businessName), [...(byKey.get(nameKey(l.businessName)) ?? []), l]);
  for (const a of unlicensed) {
    const hits = byKey.get(nameKey(a.name));
    if (hits?.length === 1) {
      await db.update(accounts).set({ licenseNumber: hits[0].licenseNumber, updatedAt: new Date() }).where(sql`${accounts.id} = ${a.id}`);
      stats.accountsEnriched++;
    }
  }
  await enrichAccountsFromLicenses(db);

  if (opts.asLeads) {
    const existing = new Set(
      (await db.select({ lic: accounts.licenseNumber, name: accounts.name }).from(accounts)).flatMap((a) => [a.lic ?? "", nameKey(a.name)]),
    );
    for (const l of list) {
      const { score, matched } = heavyEquipmentScore(l.classifications);
      if (score < minHeavy || existing.has(l.licenseNumber) || existing.has(nameKey(l.businessName))) continue;
      if (l.status && !/clear|active/i.test(l.status)) continue;
      const [a] = await db
        .insert(accounts)
        .values({
          name: displayName(l.businessName),
          type: "contractor",
          stage: "sourced",
          source: "cslb",
          city: l.city ? displayName(l.city) : null,
          licenseNumber: l.licenseNumber,
          licenseClasses: l.classifications.join(", "),
          score,
          nextStep: `Check fleet size (license ${matched.join(", ")})`,
        })
        .returning({ id: accounts.id });
      existing.add(l.licenseNumber);
      await db.insert(activities).values({
        accountId: a.id, kind: "system", integration: "cslb",
        summary: `Lead created from CSLB list: classes ${l.classifications.join(", ")}`,
      });
      stats.leadsCreated++;
    }
  }

  await db.insert(syncRuns).values({ integration: "cslb", mode: "file", ok: true, stats, startedAt: started, finishedAt: new Date() });
  return stats;
}
