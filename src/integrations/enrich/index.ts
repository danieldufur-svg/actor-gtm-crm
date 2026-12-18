import { desc, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { accounts, activities, enrichments, machines, syncRuns } from "@/db/schema";
import { aiPrompt, fleetEstimate, guessDomain, mockEmailPattern, mockFirstLine, mockResearch, type EnrichField, type EnrichInput } from "@/lib/enrich";
import { categoryLabel, companyTypeLabel } from "@/lib/outreach";

/**
 * Enrichment adapter. Each column runs mock (offline, from CRM facts; labelled Mock) unless its
 * provider key is set: HUNTER_API_KEY for website / email pattern, ANTHROPIC_API_KEY for research
 * and first line. ENRICH_MODE=mock forces mock everywhere.
 */
export function enrichMode(field: EnrichField): "mock" | "live" {
  if (process.env.ENRICH_MODE === "mock") return "mock";
  if (field === "fleet_estimate") return "live"; // computed from the CRM's own data
  if (field === "website" || field === "email_pattern") return process.env.HUNTER_API_KEY ? "live" : "mock";
  return process.env.ANTHROPIC_API_KEY ? "live" : "mock";
}

export async function loadEnrichInputs(db: Db, ids?: string[]): Promise<Map<string, EnrichInput>> {
  const accts = await db.select().from(accounts).where(ids?.length ? inArray(accounts.id, ids) : sql`true`);
  const [ms, comments] = await Promise.all([
    db.select({ accountId: machines.accountId, kind: machines.kind }).from(machines),
    db.select({ accountId: activities.accountId, summary: activities.summary }).from(activities).where(eq(activities.integration, "comment")).orderBy(desc(activities.occurredAt)),
  ]);
  const kinds = new Map<string, (string | null)[]>();
  for (const m of ms) kinds.set(m.accountId, [...(kinds.get(m.accountId) ?? []), m.kind]);
  const latest = new Map<string, string>();
  for (const c of comments) if (!latest.has(c.accountId)) latest.set(c.accountId, c.summary);
  return new Map(
    accts.map((a) => [
      a.id,
      {
        name: a.name, city: a.city, category: categoryLabel(a.category), type: companyTypeLabel(a.type) ?? a.type, companySize: a.companySize,
        machineKinds: kinds.get(a.id) ?? [], fleetSize: a.fleetSize, latestComment: latest.get(a.id) ?? null, pipeline: a.pipeline,
      },
    ]),
  );
}

async function hunter(name: string): Promise<{ domain: string | null; pattern: string | null }> {
  const q = new URLSearchParams({ company: name, limit: "1", api_key: process.env.HUNTER_API_KEY! });
  const r = await fetch(`https://api.hunter.io/v2/domain-search?${q}`);
  if (!r.ok) throw new Error(`Hunter ${r.status}`);
  const j = (await r.json()) as { data?: { domain?: string; pattern?: string } };
  return { domain: j.data?.domain ?? null, pattern: j.data?.pattern ?? null };
}

async function claude(prompt: string): Promise<string> {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY!, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL ?? "claude-haiku-5-5", max_tokens: 200, messages: [{ role: "user", content: prompt }] }),
  });
  if (!r.ok) throw new Error(`Anthropic ${r.status}`);
  const j = (await r.json()) as { content?: { type: string; text?: string }[] };
  return (j.content ?? []).map((c) => c.text ?? "").join("").trim();
}

async function valueFor(field: EnrichField, i: EnrichInput, mode: "mock" | "live", current: Map<string, string>): Promise<{ value: string | null; provider: string }> {
  if (field === "fleet_estimate") return { value: fleetEstimate(i), provider: "crm" };
  if (field === "website" || field === "email_pattern") {
    if (mode === "live") {
      const h = await hunter(i.name);
      return { value: field === "website" ? h.domain : h.pattern && h.domain ? `${h.pattern}@${h.domain}` : null, provider: "hunter" };
    }
    const domain = current.get("website") ?? guessDomain(i.name);
    return { value: field === "website" ? domain : mockEmailPattern(domain), provider: "mock" };
  }
  if (mode === "live") return { value: await claude(aiPrompt(field, i)), provider: "anthropic" };
  return { value: field === "research" ? mockResearch(i) : mockFirstLine(i), provider: "mock" };
}

export type EnrichStats = { filled: number; failed: number; mode: "mock" | "live" };

/** Fill one column for the given companies (or all). Overwrites earlier values for that column. */
export async function runEnrichColumn(db: Db, field: EnrichField, ids?: string[], limit = 150): Promise<EnrichStats> {
  const started = new Date();
  const mode = enrichMode(field);
  const inputs = [...(await loadEnrichInputs(db, ids)).entries()].slice(0, limit);
  const existing = await db.select().from(enrichments);
  const byAccount = new Map<string, Map<string, string>>();
  for (const e of existing) if (e.value) byAccount.set(e.accountId, (byAccount.get(e.accountId) ?? new Map()).set(e.field, e.value));
  const stats: EnrichStats = { filled: 0, failed: 0, mode };
  for (const [id, i] of inputs) {
    try {
      const { value, provider } = await valueFor(field, i, mode, byAccount.get(id) ?? new Map());
      const row = { accountId: id, field, value, provider, mode: provider === "mock" ? "mock" : "live" };
      await db.insert(enrichments).values(row).onConflictDoUpdate({ target: [enrichments.accountId, enrichments.field], set: { ...row, updatedAt: new Date() } });
      stats.filled++;
    } catch {
      stats.failed++;
    }
  }
  await db.insert(syncRuns).values({ integration: "enrich", mode, ok: stats.failed === 0, stats: { filled: stats.filled, failed: stats.failed }, startedAt: started, finishedAt: new Date() });
  return stats;
}
