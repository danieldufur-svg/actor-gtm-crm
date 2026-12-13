import { expect, it } from "vitest";
import { channelFunnel, connectRate, mockHistory, rate, weekStarts, weeklyCounts } from "./analytics";

it("counts how far each channel's leads got, cumulatively", () => {
  const rows = channelFunnel([
    { source: "permit", stage: "sourced" },
    { source: "permit", stage: "site_visit" },
    { source: "referral", stage: "live" },
  ]);
  expect(rows[0]).toEqual({ source: "permit", leads: 2, contacted: 1, siteVisit: 1, closed: 0, live: 0 });
  expect(rows[1]).toEqual({ source: "referral", leads: 1, contacted: 1, siteVisit: 1, closed: 1, live: 1 });
  expect(rate(1, 3)).toBe(33);
  expect(rate(1, 0)).toBeNull();
});

it("buckets activity into Monday-start weeks ending this week", () => {
  const now = new Date("2026-12-13T18:00:00Z"); // a Sunday
  const ws = weekStarts(now, 2);
  expect(ws.map((d) => d.toISOString().slice(0, 10))).toEqual(["2026-11-30", "2026-12-07"]);
  const pts = weeklyCounts([new Date("2026-12-08T10:00:00Z"), new Date("2026-12-01T10:00:00Z"), new Date("2026-12-13T10:00:00Z"), new Date("2026-11-01T10:00:00Z")], now, 2);
  expect(pts.map((p) => p.value)).toEqual([1, 2]);
});

it("works out connect rate and keeps mock history stable", () => {
  expect(connectRate(["connected", "voicemail", "no_answer", "replied"], new Set(["connected", "replied"]))).toBe(50);
  const now = new Date("2026-12-13T18:00:00Z");
  expect(mockHistory(now).outreach.map((p) => p.value)).toEqual(mockHistory(now).outreach.map((p) => p.value));
  expect(mockHistory(now).outreach).toHaveLength(12);
});

it("ends mock trends on today's real number", async () => {
  const { anchorTo } = await import("./analytics");
  const pts = [1, 2, 4, 5].map((value, i) => ({ weekStart: new Date(i), label: String(i), value }));
  expect(anchorTo(pts, 3).map((p) => p.value)).toEqual([1, 1, 2, 3]);
  expect(anchorTo(pts, 0).map((p) => p.value)).toEqual([0, 0, 0, 0]);
});
