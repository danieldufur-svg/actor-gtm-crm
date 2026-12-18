import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { accounts, syncRuns } from "@/db/schema";

/**
 * Delete every sample company in one pipeline (with its contacts, activity, machines and job
 * openings, which cascade). Real leads are never touched: only rows flagged isSample.
 * Deploys never re-add them: the sample steps only run once per database.
 */
export async function removeSampleCompanies(db: Db, pipeline: "demo" | "rental" | "sales" = "demo"): Promise<string[]> {
  const gone = await db
    .delete(accounts)
    .where(and(eq(accounts.isSample, true), eq(accounts.pipeline, pipeline)))
    .returning({ name: accounts.name });
  await db.insert(syncRuns).values({ integration: `samples-removed-${pipeline}`, mode: "file", ok: true, stats: { removed: gone.length }, finishedAt: new Date() });
  return gone.map((g) => g.name);
}
