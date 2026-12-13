import { and, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { accounts, activities, contacts, licenses, permits, syncRuns } from "@/db/schema";
import { displayName, nameKey } from "@/lib/business-name";
import { accountScore, LEAD_THRESHOLD, scorePermit, WATCH_THRESHOLD } from "@/lib/permit-score";
import { permitAdapters, permitsMode, type PermitsMode } from "./index";
import type { NormalizedPermit, PermitAdapter } from "./types";
import { isOwnerBuilderContact } from "./sf";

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
  opts: { mode?: PermitsMode; sinceDays?: number; adapters?: PermitAdapter[] } = {},
): Promise<PermitSyncStats> {
  const mode = opts.mode ?? permitsMode();
  const stats: PermitSyncStats = {
    fetched: 0, upserted: 0, leads: 0, watch: 0, accountsCreated: 0, accountsMatched: 0, ownerBuilder: 0, failedSources: 0,
  };
  const errors: string[] = [];
  const started = new Date();

  const fetched: NormalizedPermit[] = [];
  for (const adapter of opts.adapters ?? permitAdapters(mode)) {
    try {
      fetched.push(...(await adapter.fetchRecent({ sinceDays: opts.sinceDays ?? 45 })));
    } catch (e) {
      stats.failedSources++;
      errors.push(`${adapter.label}: ${(e as Error).message}`);
    }
  }
  // SF lists some permits once per address; keep the first row for each (source, number).
  const seen = new Set<string>();
  const unique = fetched.filter((p) => {
    const k = `${p.source}:${p.permitNumber}`;
    return seen.has(k) ? false : (seen.add(k), true);
  });
  stats.fetched = unique.length;

  // Existing accounts, keyed for matching.
  const existing = await db.select({ id: accounts.id, name: accounts.name, license: accounts.licenseNumber, score: accounts.score }).from(accounts);
  const byLicense = new Map(existing.filter((a) => a.license).map((a) => [a.license!, a]));
  const byName = new Map(existing.map((a) => [nameKey(a.name), a]));

  // Group lead/watch permits per builder so several permits from one company count together.
  type Scored = NormalizedPermit & ReturnType<typeof scorePermit>;
  const scored: Scored[] = unique.map((p) => ({ ...p, ...scorePermit(p) }));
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
  // Save in batches: one round trip per 200 permits instead of one per permit.
  const rows = scored.map((p) => {
    const key = p.contractorName ? (p.contractorLicense ? `lic:${p.contractorLicense}` : `name:${nameKey(p.contractorName)}`) : null;
    return {
      source: p.source, permitNumber: p.permitNumber, city: p.city, address: p.address, description: p.description,
      workType: p.workType, subtype: p.subtype, valuation: p.valuation, issuedOn: p.issuedOn,
      contractorName: p.contractorName, contractorLicense: p.contractorLicense, ownerBuilder: p.ownerBuilder,
      lat: p.lat, lng: p.lng, sourceUrl: p.sourceUrl, score: p.score, tier: p.tier, reasons: p.reasons,
      accountId: key ? accountFor.get(key) ?? null : null,
    };
  });
  const excluded = (col: { name: string }) => sql.raw(`excluded."${col.name}"`);
  const updatable = [
    permits.city, permits.address, permits.description, permits.workType, permits.subtype, permits.valuation,
    permits.issuedOn, permits.contractorName, permits.contractorLicense, permits.ownerBuilder, permits.lat,
    permits.lng, permits.sourceUrl, permits.score, permits.tier, permits.reasons,
  ];
  const keyOf = Object.fromEntries(Object.entries(permits).filter(([, v]) => updatable.includes(v as never)).map(([k, v]) => [k, v])) as Record<string, { name: string }>;
  for (let i = 0; i < rows.length; i += 200) {
    const batch = rows.slice(i, i + 200);
    await db
      .insert(permits)
      .values(batch)
      .onConflictDoUpdate({
        target: [permits.source, permits.permitNumber],
        set: {
          ...Object.fromEntries(Object.entries(keyOf).map(([k, col]) => [k, excluded(col)])),
          accountId: sql`coalesce(${permits.accountId}, excluded.account_id)`,
          updatedAt: new Date(),
        },
      });
    stats.upserted += batch.length;
  }

  const newSignals = rows
    .filter((r) => r.accountId && r.tier !== "low" && !known.has(`${r.source}:${r.permitNumber}`))
    .map((r) => ({
      accountId: r.accountId!,
      kind: "system" as const,
      integration: "permits",
      summary: `New permit ${r.permitNumber} at ${r.address} (score ${r.score}: ${r.reasons.slice(0, 3).join(", ")})`,
    }));
  for (let i = 0; i < newSignals.length; i += 200) await db.insert(activities).values(newSignals.slice(i, i + 200));

  await removeOwnerPlaceholderAccounts(db);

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

/**
 * Earlier syncs could turn SF's "Owner Builder" placeholder into a company. Remove such
 * accounts, but only untouched ones: created from permits, still Sourced, no people added.
 */
export async function removeOwnerPlaceholderAccounts(db: Db) {
  const candidates = await db
    .select({ id: accounts.id, name: accounts.name })
    .from(accounts)
    .where(and(eq(accounts.source, "permit"), eq(accounts.stage, "sourced")));
  for (const a of candidates.filter((c) => isOwnerBuilderContact(c.name, "1234567"))) {
    const people = await db.select({ id: contacts.id }).from(contacts).where(eq(contacts.accountId, a.id)).limit(1);
    if (people.length === 0) await db.delete(accounts).where(eq(accounts.id, a.id));
  }
}
