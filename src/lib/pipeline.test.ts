import { describe, expect, it } from "vitest";
import { conversion, effectiveStage, formatAgo, funnelCounts, isQuiet, isStreaming } from "./pipeline";

const now = new Date("2026-12-11T12:00:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000);

describe("heartbeats", () => {
  it("streams inside 48h, goes quiet after", () => {
    expect(isStreaming({ lastHeartbeatAt: hoursAgo(2) }, now)).toBe(true);
    expect(isStreaming({ lastHeartbeatAt: hoursAgo(52) }, now)).toBe(false);
    expect(isQuiet({ lastHeartbeatAt: hoursAgo(52) }, now)).toBe(true);
  });
  it("a unit that never reported is not quiet, just not live", () => {
    expect(isStreaming({ lastHeartbeatAt: null }, now)).toBe(false);
    expect(isQuiet({ lastHeartbeatAt: null }, now)).toBe(false);
  });
});

describe("effectiveStage", () => {
  it("is live when any deployment streams", () => {
    expect(
      effectiveStage("installed", [{ lastHeartbeatAt: null }, { lastHeartbeatAt: hoursAgo(1) }], now),
    ).toBe("live");
  });
  it("drops to installed when every unit is quiet", () => {
    expect(effectiveStage("live", [{ lastHeartbeatAt: hoursAgo(80) }], now)).toBe("installed");
  });
  it("cannot be live or installed by hand without deployments", () => {
    expect(effectiveStage("live", [], now)).toBe("closed");
    expect(effectiveStage("contacted", [], now)).toBe("contacted");
  });
});

describe("funnel", () => {
  it("counts cumulatively", () => {
    const c = funnelCounts(["sourced", "contacted", "closed", "live"]);
    expect(c.sourced).toBe(4);
    expect(c.contacted).toBe(3);
    expect(c.site_visit).toBe(2);
    expect(c.live).toBe(1);
    expect(conversion(c.sourced, c.contacted)).toBe(75);
    expect(conversion(0, 0)).toBeNull();
  });
});

it("formats time since heartbeat", () => {
  expect(formatAgo(hoursAgo(0.1), now)).toBe("6 min ago");
  expect(formatAgo(hoursAgo(52), now)).toBe("2 d ago");
  expect(formatAgo(null, now)).toBe("never");
});

describe("moving deals by hand", () => {
  it("allows the sales stages and refuses the hardware ones", async () => {
    const { canMoveTo } = await import("./pipeline");
    expect(canMoveTo("contacted", "site_visit", false)).toEqual({ ok: true });
    expect(canMoveTo("closed", "sourced", false)).toEqual({ ok: true }); // a deal can fall back
    expect(canMoveTo("closed", "live", false)).toMatchObject({ ok: false, reason: expect.stringMatching(/automatically/) });
    expect(canMoveTo("closed", "installed", false).ok).toBe(false);
    expect(canMoveTo("installed", "contacted", true)).toMatchObject({ ok: false, reason: expect.stringMatching(/hardware installed/) });
    expect(canMoveTo("sourced", "sourced", false).ok).toBe(false);
  });
});

describe("deal quiet flags and machine counts", () => {
  it("flags open deals untouched for 14+ days, never installed or live ones", async () => {
    const { dealQuietDays, machinesFor } = await import("./pipeline");
    const daysAgo = (d: number) => new Date(now.getTime() - d * 86400_000);
    expect(dealQuietDays("contacted", daysAgo(13), now)).toBeNull();
    expect(dealQuietDays("contacted", daysAgo(21), now)).toBe(21);
    expect(dealQuietDays("live", daysAgo(90), now)).toBeNull();
    expect(machinesFor(9, 2)).toBe(9);
    expect(machinesFor(null, 4)).toBe(4);
    expect(machinesFor(undefined, 0)).toBe(0);
  });
});
