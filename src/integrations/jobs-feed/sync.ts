import type { Db } from "@/db/client";
import { syncRuns } from "@/db/schema";
import { isBayArea, isEquipmentOperatorTitle } from "@/lib/job-postings";
import { addJobPosting } from "@/integrations/jobs/add";
import type { JobsFeedAdapter } from "./types";

export type FeedSyncStats = Record<string, number> & { fetched: number; added: number; duplicates: number; newCompanies: number; skippedNotBayArea: number; skippedNotEquipment: number };

/**
 * Pull equipment-operator postings and log each Bay Area one as a job opening (creating the company
 * as a Sourced lead when it's new). Re-running adds nothing twice.
 */
export async function syncJobsFeed(db: Db, feed: JobsFeedAdapter, now = new Date()): Promise<FeedSyncStats> {
  const started = new Date();
  const stats: FeedSyncStats = { fetched: 0, added: 0, duplicates: 0, newCompanies: 0, skippedNotBayArea: 0, skippedNotEquipment: 0 };
  try {
    const postings = await feed.fetchPostings(now);
    stats.fetched = postings.length;
    for (const p of postings) {
      if (!isEquipmentOperatorTitle(p.title)) { stats.skippedNotEquipment++; continue; }
      if (!isBayArea(p.city)) { stats.skippedNotBayArea++; continue; }
      const res = await addJobPosting(db, {
        company: p.company,
        title: p.title,
        type: "operator",
        city: p.city,
        url: p.url,
        board: feed.mode === "mock" ? "Jobs feed (mock)" : "Jobs feed",
        postedOn: p.postedOn,
        notes: p.snippet,
        account: { type: "subcontractor", isSample: feed.mode === "mock" && p.company.startsWith("Sample") },
      });
      if (res.status === "added") { stats.added++; if (res.accountCreated) stats.newCompanies++; }
      else if (res.status === "duplicate") stats.duplicates++;
    }
    await db.insert(syncRuns).values({ integration: "jobs_feed", mode: feed.mode, ok: true, stats, startedAt: started, finishedAt: new Date() });
    return stats;
  } catch (e) {
    await db.insert(syncRuns).values({ integration: "jobs_feed", mode: feed.mode, ok: false, stats, error: String(e), startedAt: started, finishedAt: new Date() });
    throw e;
  }
}
