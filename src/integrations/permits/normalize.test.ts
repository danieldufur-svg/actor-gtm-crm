import { expect, it } from "vitest";
import sf from "./fixtures/sf.json";
import sj from "./fixtures/sanjose.json";
import { normalizeSanJose, toIsoDate, type SanJoseRow } from "./sanjose";
import { normalizeSf, type SfContactRow, type SfPermitRow } from "./sf";

it("SF: joins the contractor's firm and CSLB license, uses the larger of estimated/revised cost", () => {
  const out = normalizeSf(sf.permits as SfPermitRow[], sf.contacts as SfContactRow[]);
  const shoring = out.find((p) => p.permitNumber === "202611201048")!;
  expect(shoring).toMatchObject({
    city: "San Francisco",
    address: "2672 Union St",
    contractorName: "Mueller Nicholls Inc",
    contractorLicense: "588872",
    valuation: 80000,
    issuedOn: "2026-12-08",
    ownerBuilder: false,
  });
  expect(shoring.lat).toBeCloseTo(37.796, 2);
});

it("SF: owner-builder permits have no contractor to pitch yet", () => {
  const out = normalizeSf(sf.permits as SfPermitRow[], sf.contacts as SfContactRow[]);
  expect(out.find((p) => p.permitNumber === "202611030268")).toMatchObject({
    ownerBuilder: true,
    contractorName: null,
    contractorLicense: null,
  });
});

it("San José: keeps the company, drops agent and homeowner names", () => {
  const out = normalizeSanJose(sj.records as SanJoseRow[]);
  const center = out.find((p) => p.permitNumber === "2026-148276-CI")!;
  expect(center).toMatchObject({
    contractorName: "CUSTOM HOME INVESTMENT INC",
    address: "1905 E San Antonio St",
    description: "Meditation center",
    workType: "New Construction",
    valuation: 1400000,
    issuedOn: "2026-11-19",
  });
  expect(JSON.stringify(out)).not.toMatch(/AGENT NAME|HOMEOWNER|SOLE PROPRIETOR/);
  // No contractor listed, but the applicant is a home builder: that's the lead.
  expect(out.find((p) => p.permitNumber === "2026-138360-RS")).toMatchObject({ contractorName: "EDENBRIDGE HOMES", ownerBuilder: false });
  // Homeowner-applicant with no contractor: nothing stored.
  expect(out.find((p) => p.permitNumber === "2026-126025-RS")).toMatchObject({ contractorName: null, ownerBuilder: true });
  expect(toIsoDate("1/5/2026 12:00:00 AM")).toBe("2026-01-05");
});

it("SF: recognises every owner-builder placeholder seen in the 2026 data", async () => {
  const { isOwnerBuilderContact } = await import("./sf");
  expect(isOwnerBuilderContact("Owner Builder", "OWN")).toBe(true);
  expect(isOwnerBuilderContact("Owner", "OWNER")).toBe(true);
  expect(isOwnerBuilderContact("Homeowner's Permit", "000001")).toBe(true);
  expect(isOwnerBuilderContact("Mueller Nicholls Inc", "588872")).toBe(false);
  expect(isOwnerBuilderContact("Brady Construction Inc", "")).toBe(true); // no real license: don't pitch
});
