import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Stage } from "@/db/schema";
import { effectiveStage, funnelCounts, isQuiet, isStreaming, STAGE_ORDER } from "./pipeline";
import { summarizeCalls, type CallSummary } from "./calls";

const { accounts, machines, deployments, permits, licenses, syncRuns } = schema;

export type PipelineCard = {
  id: string;
  name: string;
  type: string;
  source: string;
  city: string | null;
  score: number | null;
  fleetSize: number | null;
  nextStep: string | null;
  category: string | null;
  outreachMedium: string | null;
  isSample: boolean;
  stage: Stage;
  streaming: number;
  quiet: number;
  dataHours7d: number;
};

export type MachineHealth = {
  id: string;
  label: string;
  account: string;
  lastHeartbeatAt: Date | null;
  quiet: boolean;
};

export type PipelineFilter = { category?: string; medium?: string };

export async function getPipeline(now = new Date(), filter: PipelineFilter = {}) {
  const db = await getDb();
  const [accts, machs, deps, permitRows] = await Promise.all([
    db.select().from(accounts).orderBy(desc(accounts.score)),
    db.select().from(machines),
    db.select().from(deployments),
    db
      .select({ p: permits, classes: licenses.classifications, accountName: accounts.name })
      .from(permits)
      .leftJoin(licenses, eq(licenses.licenseNumber, permits.contractorLicense))
      .leftJoin(accounts, eq(accounts.id, permits.accountId))
      .where(inArray(permits.tier, ["lead", "watch"]))
      .orderBy(desc(permits.score), desc(permits.issuedOn))
      .limit(12),
  ]);

  const machineById = new Map(machs.map((m) => [m.id, m]));
  const depsByAccount = new Map<string, typeof deps>();
  for (const d of deps) {
    const m = machineById.get(d.machineId);
    if (!m) continue;
    depsByAccount.set(m.accountId, [...(depsByAccount.get(m.accountId) ?? []), d]);
  }

  const allCards: PipelineCard[] = accts.map((a) => {
    const ds = depsByAccount.get(a.id) ?? [];
    return {
      id: a.id,
      name: a.name,
      type: a.type,
      source: a.source,
      city: a.city,
      score: a.score,
      fleetSize: a.fleetSize,
      nextStep: a.nextStep,
      category: a.category,
      outreachMedium: a.outreachMedium,
      isSample: a.isSample,
      stage: effectiveStage(a.stage, ds, now),
      streaming: ds.filter((d) => isStreaming(d, now)).length,
      quiet: ds.filter((d) => isQuiet(d, now)).length,
      dataHours7d: ds.reduce((sum, d) => sum + d.dataHours7d, 0),
    };
  });

  const mediumCounts = Object.fromEntries(
    ["cold_email", "cold_call", "gift_basket"].map((m) => [m, allCards.filter((c) => c.outreachMedium === m).length]),
  ) as Record<string, number>;
  const cards = allCards.filter(
    (c) => (!filter.category || c.category === filter.category) && (!filter.medium || c.outreachMedium === filter.medium),
  );

  const byStage = Object.fromEntries(
    STAGE_ORDER.map((s) => [s, cards.filter((c) => c.stage === s)]),
  ) as Record<Stage, PipelineCard[]>;

  const accountName = new Map(accts.map((a) => [a.id, a.name]));
  const health: MachineHealth[] = deps
    .filter((d) => d.lastHeartbeatAt)
    .map((d) => {
      const m = machineById.get(d.machineId)!;
      return {
        id: d.id,
        label: `${m.make} ${m.model}`,
        account: accountName.get(m.accountId) ?? "",
        lastHeartbeatAt: d.lastHeartbeatAt,
        quiet: isQuiet(d, now),
      };
    })
    .sort((a, b) => Number(b.quiet) - Number(a.quiet));

  return {
    byStage,
    funnel: funnelCounts(cards.map((c) => c.stage)),
    kpis: {
      liveMachines: deps.filter((d) => isStreaming(d, now)).length,
      quietMachines: deps.filter((d) => isQuiet(d, now)).length,
      dataHours7d: deps.reduce((s, d) => s + d.dataHours7d, 0),
      fromPermits: cards.filter((c) => c.source === "permit").length,
    },
    health,
    permits: permitRows.map((r) => ({ ...r.p, classes: r.classes ?? [], accountName: r.accountName })),
    hasSample: accts.some((a) => a.isSample),
    mediumCounts,
  };
}

export type IntegrationStatus = { name: string; status: "live" | "mock" | "error" | "planned"; detail: string };

export async function getIntegrationStatus(): Promise<IntegrationStatus[]> {
  const db = await getDb();
  const lastRun = async (integration: string) =>
    (await db.select().from(syncRuns).where(eq(syncRuns.integration, integration)).orderBy(desc(syncRuns.startedAt)).limit(1))[0];
  const [permitsRun, cslbRun, phoneRun, [{ n: licenseCount }], [{ n: permitCount }]] = await Promise.all([
    lastRun("permits"),
    lastRun("cslb"),
    lastRun("phone"),
    db.select({ n: sql<number>`count(*)::int` }).from(licenses),
    db.select({ n: sql<number>`count(*)::int` }).from(permits).where(and(eq(permits.tier, "lead"))),
  ]);
  const time = (d?: Date | null) =>
    d ? d.toLocaleString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "never";

  return [
    { name: "CSV lead import", status: "live", detail: "script" },
    {
      name: "City permits",
      status: !permitsRun ? "planned" : !permitsRun.ok ? "error" : permitsRun.mode === "mock" ? "mock" : "live",
      detail: permitsRun ? `${time(permitsRun.finishedAt)} · ${permitCount} leads` : "not synced",
    },
    {
      name: "CSLB licenses",
      status: licenseCount > 0 ? "live" : "planned",
      detail: licenseCount > 0 ? `${licenseCount.toLocaleString()} on file · ${time(cslbRun?.finishedAt)}` : "import a list",
    },
    {
      name: "Phone contacts",
      status: phoneRun ? "live" : "planned",
      detail: phoneRun ? `${phoneRun.stats.contactsAdded ?? 0} added · ${time(phoneRun.finishedAt)}` : "vCard import",
    },
    { name: "Cold email", status: "planned", detail: "" },
    { name: "Twilio SMS", status: "planned", detail: "" },
    { name: "Cal.com", status: "planned", detail: "" },
    { name: "Dropbox Sign", status: "planned", detail: "" },
    { name: "Telematics (AEMP)", status: "mock", detail: "" },
    { name: "Slack alerts", status: "planned", detail: "" },
  ];
}

export type ContactRow = {
  id: string;
  name: string;
  role: string | null;
  phone: string | null;
  email: string | null;
  accountId: string;
  accountName: string;
  stage: string;
  category: string | null;
  isSample: boolean;
  calls: CallSummary;
  history: { at: Date; outcome: string | null; summary: string }[];
};

export type ContactFilter = { q?: string; status?: "not_called" | "called"; outcome?: string };

export async function getContacts(filter: ContactFilter = {}) {
  const db = await getDb();
  const [rows, callRows] = await Promise.all([
    db
      .select({ c: schema.contacts, accountName: accounts.name, stage: accounts.stage, category: accounts.category, isSample: accounts.isSample })
      .from(schema.contacts)
      .innerJoin(accounts, eq(accounts.id, schema.contacts.accountId))
      .orderBy(accounts.name, schema.contacts.name),
    db
      .select({
        contactId: schema.activities.contactId,
        occurredAt: schema.activities.occurredAt,
        outcome: schema.activities.outcome,
        summary: schema.activities.summary,
      })
      .from(schema.activities)
      .where(eq(schema.activities.kind, "call"))
      .orderBy(desc(schema.activities.occurredAt)),
  ]);

  const callsBy = new Map<string, typeof callRows>();
  for (const c of callRows) if (c.contactId) callsBy.set(c.contactId, [...(callsBy.get(c.contactId) ?? []), c]);

  const all: ContactRow[] = rows.map((r) => {
    const calls = callsBy.get(r.c.id) ?? [];
    return {
      id: r.c.id,
      name: r.c.name,
      role: r.c.role,
      phone: r.c.phone,
      email: r.c.email,
      accountId: r.c.accountId,
      accountName: r.accountName,
      stage: r.stage,
      category: r.category,
      isSample: r.isSample,
      calls: summarizeCalls(calls),
      history: calls.slice(0, 5).map((c) => ({ at: c.occurredAt, outcome: c.outcome, summary: c.summary })),
    };
  });

  const q = filter.q?.trim().toLowerCase();
  const list = all.filter(
    (c) =>
      (!q || [c.name, c.accountName, c.phone ?? "", c.email ?? "", c.role ?? ""].some((v) => v.toLowerCase().includes(q))) &&
      (!filter.status || c.calls.status === filter.status) &&
      (!filter.outcome || c.calls.lastOutcome === filter.outcome),
  );
  // People you haven't called first, then the ones called longest ago.
  list.sort((a, b) => (a.calls.lastAt?.getTime() ?? 0) - (b.calls.lastAt?.getTime() ?? 0));

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return {
    contacts: list,
    counts: {
      all: all.length,
      notCalled: all.filter((c) => c.calls.status === "not_called").length,
      called: all.filter((c) => c.calls.status === "called").length,
      callsToday: callRows.filter((c) => c.occurredAt >= today).length,
    },
    accountNames: [...new Set(rows.map((r) => r.accountName))].sort(),
  };
}

export async function getRecentCalls(limit = 8) {
  const db = await getDb();
  return db
    .select({
      id: schema.activities.id,
      at: schema.activities.occurredAt,
      outcome: schema.activities.outcome,
      summary: schema.activities.summary,
      contactName: schema.contacts.name,
      accountName: accounts.name,
    })
    .from(schema.activities)
    .leftJoin(schema.contacts, eq(schema.contacts.id, schema.activities.contactId))
    .innerJoin(accounts, eq(accounts.id, schema.activities.accountId))
    .where(eq(schema.activities.kind, "call"))
    .orderBy(desc(schema.activities.occurredAt))
    .limit(limit);
}
