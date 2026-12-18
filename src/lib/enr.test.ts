import { describe, expect, it } from "vitest";
import { enrCategory, enrDisplayName, enrSectors, formatRevenue, parseEnrCsv, splitFirm } from "./enr";

describe("splitFirm", () => {
  it("splits name and HQ", () => {
    expect(splitFirm("MASTEC INC., Coral Gables, Fla. †")).toEqual({ name: "MASTEC INC.", location: "Coral Gables, Fla." });
  });
  it("keeps a comma suffix with the name", () => {
    expect(splitFirm("ACME BUILDERS, INC., Houston, Texas")).toEqual({ name: "ACME BUILDERS, INC.", location: "Houston, Texas" });
  });
  it("handles a name with no location", () => {
    expect(splitFirm("ACME")).toEqual({ name: "ACME", location: null });
  });
});

describe("parseEnrCsv", () => {
  const csv = [
    "rank,firm,revenue,industrial_petroleum,telecom,gen_bldg",
    "6,\"MASTEC INC., Coral Gables, Fla.\",\"14,299.2\",16,25,1",
    "13,\"MCDERMOTT INTERNATIONAL, Houston, Texas\",\"9,954.0\",99,0,0",
    ",no rank,1,1,1,1",
    "50,\"SOMEBODY CO., Reno, Nev.\",NA,NA,-5,80",
  ].join("\n");
  const { rows, skipped } = parseEnrCsv(csv);
  it("reads rows and skips ones without a rank", () => {
    expect(rows).toHaveLength(3);
    expect(skipped).toBe(1);
  });
  it("reads the markets", () => {
    expect(rows[0]).toMatchObject({ rank: 6, name: "MASTEC INC.", location: "Coral Gables, Fla.", revenueMil: 14299.2, industrialPetroleumPct: 16, telecomPct: 25 });
    expect(rows[2]).toMatchObject({ revenueMil: null, industrialPetroleumPct: 0, telecomPct: 0 });
  });
  it("tags sectors at 25% or more", () => {
    expect(enrSectors(rows[0])).toEqual(["telecom"]);
    expect(enrSectors(rows[1])).toEqual(["petroleum"]);
    expect(enrSectors(rows[2])).toEqual([]);
  });
});

describe("formatRevenue", () => {
  it("uses B and M", () => {
    expect(formatRevenue(14299.2)).toBe("$14.3B");
    expect(formatRevenue(772)).toBe("$772M");
    expect(formatRevenue(null)).toBe("—");
  });
});

describe("enrCategory", () => {
  it("labels telecom as data centers and petroleum as petroleum", () => {
    expect(enrCategory({ industrialPetroleumPct: 0, telecomPct: 40 })).toBe("data_centers");
    expect(enrCategory({ industrialPetroleumPct: 66, telecomPct: 0 })).toBe("petroleum");
    expect(enrCategory({ industrialPetroleumPct: 30, telecomPct: 45 })).toBe("data_centers");
    expect(enrCategory({ industrialPetroleumPct: 60, telecomPct: 30 })).toBe("petroleum");
    expect(enrCategory({ industrialPetroleumPct: 10, telecomPct: 10 })).toBeNull();
  });
});

describe("enrDisplayName", () => {
  it("title-cases and keeps initials", () => {
    expect(enrDisplayName("DPR CONSTRUCTION")).toBe("DPR Construction");
    expect(enrDisplayName("MCDERMOTT INTERNATIONAL")).toBe("McDermott International");
    expect(enrDisplayName("THE WHITING-TURNER CONTRACTING CO.")).toBe("The Whiting-Turner Contracting Co.");
    expect(enrDisplayName("JE DUNN CONSTRUCTION CO.")).toBe("JE Dunn Construction Co.");
    expect(enrDisplayName("MASTEC INC.")).toBe("Mastec Inc.");
    expect(enrDisplayName("W.T. RICH CO.")).toBe("W.T. Rich Co.");
  });
});
