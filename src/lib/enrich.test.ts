import { describe, expect, it } from "vitest";
import { aiPrompt, fleetEstimate, guessDomain, mockFirstLine, mockResearch, type EnrichInput } from "./enrich";

const base: EnrichInput = { name: "Fluor", city: "Irving, Texas", category: "Petroleum", type: "General contractor", companySize: "500+", machineKinds: [], fleetSize: null, latestComment: null, pipeline: "demo" };

describe("enrich", () => {
  it("guesses a domain", () => {
    expect(guessDomain("The Whiting-Turner Contracting Co.")).toBe("whitingturnercontracting.com");
    expect(guessDomain("Quinn Company (Cat dealer)")).toBe("quinn.com");
  });
  it("estimates fleets", () => {
    expect(fleetEstimate({ ...base, machineKinds: ["Excavator", "Excavator"] })).toBe("2 logged");
    expect(fleetEstimate({ ...base, fleetSize: 40 })).toBe("~40 machines");
    expect(fleetEstimate(base)).toBe("150+ (from size)");
    expect(fleetEstimate({ ...base, type: "Equipment dealer" })).toBe("1,000+ (from size)");
    expect(fleetEstimate({ ...base, companySize: null })).toBe("unknown");
  });
  it("writes mock research and first lines from CRM facts", () => {
    expect(mockResearch(base)).toMatch(/^Fluor based in Irving, Texas \(Petroleum · General contractor\)\. Plant and pipeline/);
    expect(mockFirstLine(base)).toContain("around Irving");
  });
  it("builds an AI prompt from facts only", () => {
    const p = aiPrompt("first_line", { ...base, latestComment: "Met at ConExpo" });
    expect(p).toContain("Latest note: Met at ConExpo");
    expect(p).not.toContain("Machines logged");
  });
});
