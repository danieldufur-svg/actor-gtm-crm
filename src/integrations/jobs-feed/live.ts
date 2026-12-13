import type { FeedPosting, JobsFeedAdapter } from "./types";

/**
 * Live adapter for a licensed jobs API (we never scrape job boards: their terms forbid it).
 * Expects JOBS_API_URL to return JSON { jobs: [{ id, company, title, city, url, posted_on, snippet }] }
 * for a heavy-equipment-operator, Bay Area query, authorised with JOBS_API_KEY.
 * Map a specific provider's fields here when one is chosen.
 */
export function liveJobsFeed(url: string, key: string): JobsFeedAdapter {
  return {
    mode: "live",
    async fetchPostings() {
      const q = new URL(url);
      q.searchParams.set("q", "excavator OR loader OR \"heavy equipment\" operator");
      q.searchParams.set("location", "San Francisco Bay Area, CA");
      const res = await fetch(q, { headers: { Authorization: `Bearer ${key}`, Accept: "application/json" }, cache: "no-store" });
      if (!res.ok) throw new Error(`Jobs API answered ${res.status}`);
      const body = (await res.json()) as { jobs?: Record<string, unknown>[] };
      const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
      return (body.jobs ?? []).flatMap((j): FeedPosting[] => {
        const company = str(j.company), title = str(j.title);
        if (!company || !title) return [];
        const u = str(j.url);
        return [{ externalId: String(j.id ?? `${company}|${title}`), company, title, city: str(j.city), url: u && /^https?:\/\//.test(u) ? u : null, postedOn: str(j.posted_on)?.slice(0, 10) ?? null, snippet: str(j.snippet) }];
      });
    },
  };
}
