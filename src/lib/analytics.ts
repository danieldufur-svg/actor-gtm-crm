/**
 * Analytics: pure functions over pipeline cards and activity, plus a labelled mock history
 * used until there is enough real activity to chart.
 */
import { STAGE_ORDER } from "./pipeline";

const DAY = 24 * 60 * 60 * 1000;
const reached = (stage: string, target: string) => STAGE_ORDER.indexOf(stage as never) >= STAGE_ORDER.indexOf(target as never);

export type ChannelRow = { source: string; leads: number; contacted: number; siteVisit: number; closed: number; live: number };

/** Per lead channel: how many leads reached each stage (cumulative). Sorted by leads, biggest first. */
export function channelFunnel(cards: { source: string; stage: string }[]): ChannelRow[] {
  const by = new Map<string, ChannelRow>();
  for (const c of cards) {
    const r = by.get(c.source) ?? { source: c.source, leads: 0, contacted: 0, siteVisit: 0, closed: 0, live: 0 };
    r.leads++;
    if (reached(c.stage, "contacted")) r.contacted++;
    if (reached(c.stage, "site_visit")) r.siteVisit++;
    if (reached(c.stage, "closed")) r.closed++;
    if (c.stage === "live") r.live++;
    by.set(c.source, r);
  }
  return [...by.values()].sort((a, b) => b.leads - a.leads || a.source.localeCompare(b.source));
}

export function rate(part: number, whole: number): number | null {
  return whole ? Math.round((part / whole) * 100) : null;
}

export type WeekPoint = { weekStart: Date; label: string; value: number };

/** Monday-start weeks, oldest first, ending with the current week. */
export function weekStarts(now: Date, weeks: number): Date[] {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const back = (d.getUTCDay() + 6) % 7;
  const monday = d.getTime() - back * DAY;
  return Array.from({ length: weeks }, (_, i) => new Date(monday - (weeks - 1 - i) * 7 * DAY));
}

const weekLabel = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** Count events per week. */
export function weeklyCounts(dates: Date[], now: Date, weeks = 8): WeekPoint[] {
  const starts = weekStarts(now, weeks);
  return starts.map((s, i) => {
    const end = i + 1 < starts.length ? starts[i + 1].getTime() : Infinity;
    return { weekStart: s, label: weekLabel(s), value: dates.filter((d) => d.getTime() >= s.getTime() && d.getTime() < end).length };
  });
}

/** Share of outreach where you actually talked to someone. */
export function connectRate(outcomes: (string | null)[], talked: Set<string>): number | null {
  return rate(outcomes.filter((o) => o && talked.has(o)).length, outcomes.length);
}

/** Below this many real outreach touches in the window, the trend charts show mock history instead. */
export const MIN_REAL_TOUCHES = 25;

/** Deterministic pseudo-random in [0, 1) so mock charts don't jump on every refresh. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

export type MockHistory = {
  outreach: WeekPoint[];
  connectRate: number;
  liveMachines: WeekPoint[];
  dataHours: WeekPoint[];
  daysToStage: { stage: string; label: string; days: number }[];
};

/** A believable ramp for a first-quarter GTM motion. Always labelled "Mock" in the UI. */
export function mockHistory(now: Date, weeks = 12): MockHistory {
  const r = rng(20261213);
  const starts = weekStarts(now, weeks);
  const outreach = starts.map((s, i) => ({ weekStart: s, label: weekLabel(s), value: Math.round(18 + i * 3.2 + r() * 9) }));
  const liveMachines = starts.map((s, i) => ({ weekStart: s, label: weekLabel(s), value: Math.max(0, Math.round(i < 3 ? 0 : (i - 2) * 0.55 + r() * 0.8)) }));
  const dataHours = liveMachines.map((p) => ({ ...p, value: Math.round(p.value * (34 + r() * 8)) }));
  return {
    outreach,
    connectRate: 31,
    liveMachines,
    dataHours,
    daysToStage: [
      { stage: "contacted", label: "Sourced → Contacted", days: 4 },
      { stage: "site_visit", label: "Contacted → Site visit", days: 11 },
      { stage: "closed", label: "Site visit → Closed", days: 19 },
      { stage: "live", label: "Closed → Live (install + first data)", days: 9 },
    ],
  };
}

/** Rescale a mock series so its latest week equals today's real value, keeping the shape of the ramp. */
export function anchorTo(series: WeekPoint[], latest: number): WeekPoint[] {
  const last = series[series.length - 1]?.value ?? 0;
  if (!last) return series.map((p, i) => ({ ...p, value: i === series.length - 1 ? Math.round(latest) : 0 }));
  return series.map((p, i) => ({ ...p, value: i === series.length - 1 ? Math.round(latest) : Math.round((p.value * latest) / last) }));
}
