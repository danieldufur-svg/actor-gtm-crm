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
