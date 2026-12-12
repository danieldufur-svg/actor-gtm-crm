import type { Stage } from "@/db/schema";

export const QUIET_AFTER_HOURS = 48;
const HOUR = 60 * 60 * 1000;

export const STAGE_ORDER: Stage[] = [
  "sourced",
  "contacted",
  "site_visit",
  "closed",
  "installed",
  "live",
];

export const STAGE_LABEL: Record<Stage, string> = {
  sourced: "Sourced",
  contacted: "Contacted",
  site_visit: "Site visit",
  closed: "Closed",
  installed: "Installed",
  live: "Live",
};

export type HeartbeatLike = { lastHeartbeatAt: Date | null };

/** A deployment is streaming if it has sent a heartbeat within the quiet window. */
export function isStreaming(d: HeartbeatLike, now = new Date()): boolean {
  if (!d.lastHeartbeatAt) return false;
  return now.getTime() - d.lastHeartbeatAt.getTime() < QUIET_AFTER_HOURS * HOUR;
}

/** Installed, has reported before, but silent for 48h+: needs a follow-up. */
export function isQuiet(d: HeartbeatLike, now = new Date()): boolean {
  return d.lastHeartbeatAt !== null && !isStreaming(d, now);
}

/**
 * `live` is derived, never set by hand. An account with any streaming deployment is
 * live; one with deployments but none streaming is at most `installed`.
 */
export function effectiveStage(
  stored: Stage,
  deployments: HeartbeatLike[],
  now = new Date(),
): Stage {
  if (deployments.some((d) => isStreaming(d, now))) return "live";
  if (deployments.length > 0) return "installed";
  return stored === "live" || stored === "installed" ? "closed" : stored;
}

/** Cumulative funnel: an account at `closed` has also passed sourced/contacted/site_visit. */
export function funnelCounts(stages: Stage[]): Record<Stage, number> {
  const counts = Object.fromEntries(STAGE_ORDER.map((s) => [s, 0])) as Record<Stage, number>;
  for (const s of stages) {
    const reached = STAGE_ORDER.indexOf(s);
    for (let i = 0; i <= reached; i++) counts[STAGE_ORDER[i]]++;
  }
  return counts;
}

export function conversion(from: number, to: number): number | null {
  return from === 0 ? null : Math.round((to / from) * 100);
}

export function formatAgo(date: Date | null, now = new Date()): string {
  if (!date) return "never";
  const mins = Math.max(0, Math.round((now.getTime() - date.getTime()) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}
