import { describe, expect, it } from "vitest";
import { normalizeSanJose, type SanJoseRow } from "@/integrations/permits/sanjose";
import { normalizeSf, type SfContactRow, type SfPermitRow } from "@/integrations/permits/sf";
import sf from "@/integrations/permits/fixtures/sf.json";
import sj from "@/integrations/permits/fixtures/sanjose.json";
import { accountScore, scorePermit } from "./permit-score";

// Real records captured 2026-12-11; expectations are what a person on the GTM team would call.
const sfPermits = normalizeSf(sf.permits as SfPermitRow[], sf.contacts as SfContactRow[]);
const sjPermits = normalizeSanJose(sj.records as SanJoseRow[]);
const byNum = (n: string) => [...sfPermits, ...sjPermits].find((p) => p.permitNumber === n)!;
const tierOf = (n: string) => scorePermit(byNum(n)).tier;

describe("real permits that should become leads", () => {
  it("SF initial grading + underground utilities, $900k", () => {
    const s = scorePermit(byNum("202611030268"));
    expect(s.tier).toBe("lead");
    expect(s.reasons).toEqual(expect.arrayContaining(["grading", "underground utilities"]));
  });
  it("SF soil shoring along a property line", () => expect(tierOf("202611201048")).toBe("lead"));
  it("San José ground-up commercial, $1.4M", () => expect(tierOf("2026-148276-CI")).toBe("lead"));
  it("San José new house on a vacant lot", () => expect(tierOf("2025-144991-RS")).toBe("lead"));
});

describe("real permits that look relevant to keyword search but are not", () => {
  it("says 'no excavation' outright", () => {
    const s = scorePermit(byNum("202612031434"));
    expect(s.tier).toBe("low");
    expect(s.reasons[0]).toMatch(/no excavation/);
  });
  it("$3.75M interior demolition", () => expect(tierOf("202610159519")).toBe("low"));
  it("$4.5M tenant improvement with selective demolition", () => expect(tierOf("202606183547")).toBe("low"));
  it("window replacement that mentions shoring", () => expect(tierOf("202610280049")).toBe("low"));
  it("San José garage-to-ADU conversion and JADU", () => {
    expect(tierOf("2026-126025-RS")).not.toBe("lead");
    expect(tierOf("2026-098740-RS")).toBe("low");
  });
});

describe("accountScore", () => {
  it("rewards a builder with several qualifying permits", () => {
    // Edenbridge Homes pulled four new-house permits on one street in a week.
    const subdivision = sjPermits.filter((p) => p.description.toLowerCase().startsWith("petroni")).map((p) => scorePermit(p).score);
    expect(subdivision).toHaveLength(4);
    expect(accountScore(subdivision)).toBeGreaterThan(Math.max(...subdivision));
    expect(accountScore([])).toBe(0);
  });
});
