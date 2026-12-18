import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { accounts, activities, enrFirms, syncRuns } from "@/db/schema";
import { nameKey } from "@/lib/business-name";
import { enrCategory, enrDisplayName, formatRevenue, type EnrRow } from "@/lib/enr";

export type EnrImportStats = { read: number; kept: number; leadsCreated: number; labelled: number };

/**
 * Store the ENR Top 400 firms that do petroleum or telecom work (the rest are dropped) and put
 * each on the Sales pipeline as a Prospect labelled "Petroleum" or "Data centers"
 * (accounts.category). A firm already in the CRM keeps its stage; it only gets the label if it had none.
 */
export async function importEnrFirms(db: Db, rows: EnrRow[], listYear: number): Promise<EnrImportStats> {
  const started = new Date();
  const stats: EnrImportStats = { read: rows.length, kept: 0, leadsCreated: 0, labelled: 0 };
  const accts = await db.select({ id: accounts.id, name: accounts.name, category: accounts.category }).from(accounts);
  const byKey = new Map(accts.map((a) => [nameKey(a.name), a]));
  for (const r of rows) {
    const category = enrCategory(r);
    if (!category) continue;
    stats.kept++;
    const name = enrDisplayName(r.name);
    let account = byKey.get(nameKey(name));
    if (!account) {
      const [a] = await db
        .insert(accounts)
        .values({ name, stage: "sourced", source: "enr_top_400", city: r.location, type: "general_contractor", companySize: "500+", pipeline: "sales", salesStage: "prospect", category })
        .returning({ id: accounts.id, name: accounts.name, category: accounts.category });
      account = a;
      byKey.set(nameKey(name), a);
      stats.leadsCreated++;
      await db.insert(activities).values([
        { accountId: a.id, kind: "system", integration: "enr_top_400", summary: `Added from the ENR Top 400 (${listYear}), rank #${r.rank}` },
        {
          accountId: a.id, kind: "note", integration: "comment",
          summary: `ENR Top 400 #${r.rank} · ${formatRevenue(r.revenueMil)} construction revenue · industrial/petroleum ${r.industrialPetroleumPct}%, telecom/data centers ${r.telecomPct}%.`,
        },
      ]);
    } else if (!account.category) {
      await db.update(accounts).set({ category, updatedAt: new Date() }).where(eq(accounts.id, account.id));
      stats.labelled++;
    }
    const values = {
      listYear, rank: r.rank, name, location: r.location, revenueMil: r.revenueMil, newContractsMil: r.newContractsMil,
      industrialPetroleumPct: r.industrialPetroleumPct, telecomPct: r.telecomPct, markets: r.markets, accountId: account.id,
    };
    const [existing] = await db.select({ id: enrFirms.id }).from(enrFirms).where(and(eq(enrFirms.listYear, listYear), eq(enrFirms.name, name)));
    if (existing) await db.update(enrFirms).set({ ...values, updatedAt: new Date() }).where(eq(enrFirms.id, existing.id));
    else await db.insert(enrFirms).values(values);
  }
  await db.insert(syncRuns).values({ integration: "enr_top_400", mode: "file", ok: true, stats: { ...stats, listYear }, startedAt: started, finishedAt: new Date() });
  return stats;
}
