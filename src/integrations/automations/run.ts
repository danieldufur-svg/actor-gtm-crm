import { and, eq, ne, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { accounts, activities, appSettings, contacts, emailDrafts, enrichments, machines, syncRuns } from "@/db/schema";
import { planDrafts, RULES, type RuleId } from "@/lib/automations";
import { categoryLabel } from "@/lib/outreach";
import { pipelineStageOf } from "@/lib/rentals";
import { machinesLine, renderStep, sequenceById } from "@/lib/sequences";

export type AutomationSettings = { enabled: RuleId[]; sender: string };
const DEFAULTS: AutomationSettings = { enabled: RULES.map((r) => r.id), sender: "Daniel" };

export async function getAutomationSettings(db: Db): Promise<AutomationSettings> {
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, "automations"));
  const v = (row?.value ?? {}) as Partial<AutomationSettings>;
  return { enabled: Array.isArray(v.enabled) ? v.enabled : DEFAULTS.enabled, sender: typeof v.sender === "string" && v.sender ? v.sender : DEFAULTS.sender };
}

export async function saveAutomationSettings(db: Db, s: AutomationSettings) {
  await db.insert(appSettings).values({ key: "automations", value: s }).onConflictDoUpdate({ target: appSettings.key, set: { value: s, updatedAt: new Date() } });
}

export type AutomationStats = { drafted: number; byRule: Record<string, number> };

/**
 * Look at every company, decide which emails are due (src/lib/automations.ts) and write them to the
 * Outbox as drafts. Nothing is sent.
 */
export async function runAutomations(db: Db, now = new Date()): Promise<AutomationStats> {
  const settings = await getAutomationSettings(db);
  const [accts, people, drafts, touches, ms, firstLines] = await Promise.all([
    db.select().from(accounts).where(eq(accounts.isSample, false)),
    db.select().from(contacts),
    db.select().from(emailDrafts),
    db
      .select({ accountId: activities.accountId, at: sql<Date>`max(${activities.occurredAt})` })
      .from(activities)
      .where(and(ne(activities.kind, "system"), ne(activities.integration, "comment")))
      .groupBy(activities.accountId),
    db.select({ accountId: machines.accountId, kind: machines.kind }).from(machines),
    db.select().from(enrichments).where(eq(enrichments.field, "first_line")),
  ]);
  const lastTouch = new Map(touches.map((t) => [t.accountId, t.at ? new Date(t.at) : null]));
  // Best person to write to: someone with an email, else anyone.
  const contactFor = new Map<string, (typeof people)[number]>();
  for (const p of people) {
    const cur = contactFor.get(p.accountId);
    if (!cur || (!cur.email && p.email)) contactFor.set(p.accountId, p);
  }
  const snapshots = accts.map((a) => ({
    id: a.id, pipeline: a.pipeline, stage: pipelineStageOf(a), temperature: a.temperature,
    lastTouchAt: lastTouch.get(a.id) ?? null, createdAt: a.createdAt, contactId: contactFor.get(a.id)?.id ?? null, type: a.type,
  }));
  const plan = planDrafts(snapshots, drafts, new Set(settings.enabled), now);

  const acctById = new Map(accts.map((a) => [a.id, a]));
  const kinds = new Map<string, (string | null)[]>();
  for (const m of ms) kinds.set(m.accountId, [...(kinds.get(m.accountId) ?? []), m.kind]);
  const opener = new Map(firstLines.map((e) => [e.accountId, e.value]));
  const stats: AutomationStats = { drafted: 0, byRule: {} };

  for (const p of plan) {
    const a = acctById.get(p.accountId)!;
    const person = contactFor.get(a.id);
    const step = sequenceById(p.sequenceId)?.steps[p.step - 1];
    if (!step) continue;
    const named = person && !person.name.startsWith("[") && !/main line|switchboard|office/i.test(person.name) ? person.name : null;
    const { subject, body } = renderStep(step, {
      company: a.name, firstName: named, city: a.city, category: categoryLabel(a.category),
      machines: machinesLine(kinds.get(a.id) ?? []), firstLine: opener.get(a.id), sender: settings.sender,
    });
    const inserted = await db
      .insert(emailDrafts)
      .values({ accountId: a.id, contactId: person?.id ?? null, toEmail: person?.email ?? null, subject, body, rule: p.rule, sequenceId: p.sequenceId, step: p.step })
      .onConflictDoNothing()
      .returning({ id: emailDrafts.id });
    if (inserted.length) {
      stats.drafted++;
      stats.byRule[p.rule] = (stats.byRule[p.rule] ?? 0) + 1;
    }
  }
  await db.insert(syncRuns).values({ integration: "automations", mode: "live", ok: true, stats: { drafted: stats.drafted, ...stats.byRule }, startedAt: now, finishedAt: new Date() });
  return stats;
}
