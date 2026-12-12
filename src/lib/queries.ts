import "server-only";
import { desc } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Stage } from "@/db/schema";
import { effectiveStage, funnelCounts, isQuiet, isStreaming, STAGE_ORDER } from "./pipeline";

const { accounts, machines, deployments, permits } = schema;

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
    db.select().from(permits).orderBy(desc(permits.createdAt)).limit(10),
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

  const knownNames = new Set(accts.map((a) => a.name.toLowerCase()));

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
    permits: permitRows.map((p) => ({
      ...p,
      inPipeline: !!p.contractorName && knownNames.has(p.contractorName.toLowerCase()),
    })),
    hasSample: accts.some((a) => a.isSample),
  };
}
