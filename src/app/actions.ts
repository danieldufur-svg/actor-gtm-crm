"use server";

import { desc, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { getDb, schema } from "@/db";
import { syncPermits } from "@/integrations/permits/sync";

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
