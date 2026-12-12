import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Stage } from "@/db/schema";
import { effectiveStage, funnelCounts, isQuiet, isStreaming, STAGE_ORDER } from "./pipeline";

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

export async function getPipeline(now = new Date()) {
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

  const cards: PipelineCard[] = accts.map((a) => {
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
      isSample: a.isSample,
      stage: effectiveStage(a.stage, ds, now),
      streaming: ds.filter((d) => isStreaming(d, now)).length,
      quiet: ds.filter((d) => isQuiet(d, now)).length,
      dataHours7d: ds.reduce((sum, d) => sum + d.dataHours7d, 0),
    };
  });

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
      fromPermits: accts.filter((a) => a.source === "permit").length,
    },
    health,
    permits: permitRows.map((r) => ({ ...r.p, classes: r.classes ?? [], accountName: r.accountName })),
    hasSample: accts.some((a) => a.isSample),
  };
}

export type IntegrationStatus = { name: string; status: "live" | "mock" | "error" | "planned"; detail: string };

export async function getIntegrationStatus(): Promise<IntegrationStatus[]> {
  const db = await getDb();
  const lastRun = async (integration: string) =>
    (await db.select().from(syncRuns).where(eq(syncRuns.integration, integration)).orderBy(desc(syncRuns.startedAt)).limit(1))[0];
  const [permitsRun, cslbRun, [{ n: licenseCount }], [{ n: permitCount }]] = await Promise.all([
    lastRun("permits"),
    lastRun("cslb"),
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
    { name: "Gmail", status: "planned", detail: "" },
    { name: "Twilio SMS", status: "planned", detail: "" },
    { name: "Cal.com", status: "planned", detail: "" },
    { name: "Dropbox Sign", status: "planned", detail: "" },
    { name: "Telematics (AEMP)", status: "mock", detail: "" },
    { name: "Slack alerts", status: "planned", detail: "" },
  ];
}
