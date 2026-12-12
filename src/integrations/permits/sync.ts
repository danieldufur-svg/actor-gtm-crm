import { eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { accounts, activities, licenses, permits, syncRuns } from "@/db/schema";
import { displayName, nameKey } from "@/lib/business-name";
import { accountScore, LEAD_THRESHOLD, scorePermit, WATCH_THRESHOLD } from "@/lib/permit-score";
import { permitAdapters, permitsMode, type PermitsMode } from "./index";
import type { NormalizedPermit } from "./types";

export type PermitSyncStats = {
  fetched: number;
  upserted: number;
  leads: number;
  watch: number;
  accountsCreated: number;
  accountsMatched: number;
  ownerBuilder: number;
  failedSources: number;
};

/**
 * Pull recent permits from every city adapter, score them, store them, and turn
 * lead-tier permits into accounts (or attach them to the account that already exists).
 * Safe to re-run: permits upsert on (source, permit number) and accounts match by
 * CSLB license first, then by normalised business name.
 */
export async function syncPermits(
  db: Db,
  opts: { mode?: PermitsMode; sinceDays?: number } = {},
): Promise<PermitSyncStats> {
  const mode = opts.mode ?? permitsMode();
  const stats: PermitSyncStats = {
    fetched: 0, upserted: 0, leads: 0, watch: 0, accountsCreated: 0, accountsMatched: 0, ownerBuilder: 0, failedSources: 0,
  };
  const errors: string[] = [];
  const started = new Date();

  const fetched: NormalizedPermit[] = [];
  for (const adapter of permitAdapters(mode)) {
    try {
      fetched.push(...(await adapter.fetchRecent({ sinceDays: opts.sinceDays ?? 45 })));
    } catch (e) {
      stats.failedSources++;
      errors.push(`${adapter.label}: ${(e as Error).message}`);
    }
  }
  stats.fetched = fetched.length;

  // Existing accounts, keyed for matching.
  const existing = await db.select({ id: accounts.id, name: accounts.name, license: accounts.licenseNumber, score: accounts.score }).from(accounts);
  const byLicense = new Map(existing.filter((a) => a.license).map((a) => [a.license!, a]));
  const byName = new Map(existing.map((a) => [nameKey(a.name), a]));

  // Group lead/watch permits per builder so several permits from one company count together.
  type Scored = NormalizedPermit & ReturnType<typeof scorePermit>;
  const scored: Scored[] = fetched.map((p) => ({ ...p, ...scorePermit(p) }));
  const groups = new Map<string, Scored[]>();
  for (const p of scored) {
    if (p.tier === "lead") stats.leads++;
    if (p.tier === "watch") stats.watch++;
    if (p.ownerBuilder) stats.ownerBuilder++;
    if (!p.contractorName || p.score < WATCH_THRESHOLD) continue;
    const key = p.contractorLicense ? `lic:${p.contractorLicense}` : `name:${nameKey(p.contractorName)}`;
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }

  const accountFor = new Map<string, string>(); // group key -> account id
  for (const [key, ps] of groups) {
    const combined = accountScore(ps.map((p) => p.score));
    if (combined < LEAD_THRESHOLD) continue;
    const first = ps[0];
    const match =
      (first.contractorLicense && byLicense.get(first.contractorLicense)) || byName.get(nameKey(first.contractorName!));
    const best = ps.reduce((a, b) => (b.score > a.score ? b : a));
    const summary = `${ps.length} permit${ps.length > 1 ? "s" : ""} in ${first.city}: ${best.reasons.slice(0, 3).join(", ")}`;

    if (match) {
      accountFor.set(key, match.id);
      stats.accountsMatched++;
      if ((match.score ?? 0) < combined) {
        await db.update(accounts).set({ score: combined, updatedAt: new Date() }).where(eq(accounts.id, match.id));
      }
    } else {
      const [a] = await db
        .insert(accounts)
        .values({
          name: displayName(first.contractorName!),
          type: "contractor",
          stage: "sourced",
          source: "permit",
          city: first.city,
          licenseNumber: first.contractorLicense,
          score: combined,
          nextStep: `Review ${best.permitNumber} (${best.address})`,
        })
        .returning({ id: accounts.id });
      accountFor.set(key, a.id);
      byName.set(nameKey(first.contractorName!), { id: a.id, name: first.contractorName!, license: first.contractorLicense, score: combined });
      if (first.contractorLicense) byLicense.set(first.contractorLicense, { id: a.id, name: first.contractorName!, license: first.contractorLicense, score: combined });
      stats.accountsCreated++;
      await db.insert(activities).values({ accountId: a.id, kind: "system", integration: "permits", summary: `Lead created from permit signal. ${summary}` });
    }
  }

  // Upsert every fetched permit (low-tier ones too, so the team can see what was filtered and why).
  const known = new Set(
    (
      await db
        .select({ source: permits.source, n: permits.permitNumber })
        .from(permits)
        .where(inArray(permits.permitNumber, scored.length ? scored.map((p) => p.permitNumber) : ["-"]))
    ).map((r) => `${r.source}:${r.n}`),
  );
  for (const p of scored) {
    const key = p.contractorName ? (p.contractorLicense ? `lic:${p.contractorLicense}` : `name:${nameKey(p.contractorName)}`) : null;
    const accountId = key ? accountFor.get(key) ?? null : null;
    const row = {
      source: p.source, permitNumber: p.permitNumber, city: p.city, address: p.address, description: p.description,
      workType: p.workType, subtype: p.subtype, valuation: p.valuation, issuedOn: p.issuedOn,
      contractorName: p.contractorName, contractorLicense: p.contractorLicense, ownerBuilder: p.ownerBuilder,
      lat: p.lat, lng: p.lng, sourceUrl: p.sourceUrl, score: p.score, tier: p.tier, reasons: p.reasons, accountId,
    };
    await db
      .insert(permits)
      .values(row)
      .onConflictDoUpdate({
        target: [permits.source, permits.permitNumber],
        set: { ...row, accountId: sql`coalesce(${permits.accountId}, excluded.account_id)`, updatedAt: new Date() },
      });
    stats.upserted++;
    if (accountId && !known.has(`${p.source}:${p.permitNumber}`) && p.tier !== "low") {
      await db.insert(activities).values({
        accountId, kind: "system", integration: "permits",
        summary: `New permit ${p.permitNumber} at ${p.address} (score ${p.score}: ${p.reasons.slice(0, 3).join(", ")})`,
      });
    }
  }

  // Enrich from CSLB where we have the license on file.
  await enrichAccountsFromLicenses(db);

  await db.insert(syncRuns).values({
    integration: "permits", mode, ok: errors.length === 0, stats, error: errors.join("\n") || null, startedAt: started, finishedAt: new Date(),
  });
  if (errors.length && stats.fetched === 0) throw new Error(errors.join("\n"));
  return stats;
}

/** Fill license classes and city on accounts whose CSLB license is in the licenses table. */
export async function enrichAccountsFromLicenses(db: Db) {
  await db.execute(sql`
    update ${accounts} a set
      license_classes = array_to_string(array(select jsonb_array_elements_text(l.classifications)), ', '),
      city = coalesce(a.city, initcap(l.city)),
      updated_at = now()
    from ${licenses} l
    where a.license_number = l.license_number
  `);
}
