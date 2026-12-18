import { expect, it } from "vitest";
import { parseLeadsCsv } from "./leads-csv";

it("reads prospect category and medium of contact", () => {
  const { rows } = parseLeadsCsv("Company,Category,Medium of contact\nBay Cold Storage,Warehouse,Gift Basket\nX Co,Retail,phone\n");
  expect(rows[0]).toMatchObject({ category: "warehouses", medium: "gift_basket" });
  expect(rows[1].category).toBeUndefined(); // unknown categories are not guessed
  expect(rows[1].medium).toBe("cold_call");
});

it("maps loose spreadsheet headers and normalises values", () => {
  const csv = [
    "Company Name,Type,Lead Source,City,CSLB #,# Machines,Principal,Cell,Notes,Instagram",
    "Ridgeline Earthworks,Contractor,Permit,San Jose,123456,12,Pat Doe,555-0100,Grading permit,@ridge",
    "Peninsula Equipment,Dealer,google maps,Redwood City,,,,,,",
    ",Contractor,walk-up,Oakland,,,,,,",
  ].join("\n");

  const { rows, skipped, unmapped } = parseLeadsCsv(csv);

  expect(rows).toHaveLength(2);
  expect(rows[0]).toMatchObject({
    company: "Ridgeline Earthworks",
    type: "contractor",
    source: "permit",
    licenseNumber: "123456",
    fleetSize: 12,
    contactName: "Pat Doe",
    phone: "555-0100",
  });
  expect(rows[1]).toMatchObject({ type: "dealer", source: "places" });
  expect(skipped).toEqual([{ line: 4, reason: "no company name" }]);
  expect(unmapped).toEqual(["Instagram"]);
});

it("reads temperature and qualified in the ways people type them", async () => {
  const { toQualified, toTemperature } = await import("./outreach");
  expect(["Hot", "WARM", "cold lead", "h", ""].map(toTemperature)).toEqual(["hot", "warm", "cold", "hot", null]);
  expect(["Yes", "y", "x", "TRUE", "Qualified", "No", "not qualified", "", "0"].map(toQualified)).toEqual([true, true, true, true, true, false, false, false, false]);
});

it("reads company type and size the ways people write them", async () => {
  const { toCompanySize, toCompanyType } = await import("./outreach");
  expect(["GC", "General Contractor", "sub", "Subcontractor", "Warehouse", "3PL", "Cold storage", "Dealer", "", "Excavation"].map(toCompanyType)).toEqual([
    "general_contractor", "general_contractor", "subcontractor", "subcontractor", "warehouse", "warehouse", "warehouse", "dealer", "contractor", "contractor",
  ]);
  expect(["8", "11-50", "about 120 employees", "500+", "1,200", "", "n/a"].map(toCompanySize)).toEqual(["1–10", "11–50", "51–200", "500+", "500+", null, null]);
});

it("reads the Fit tag and keeps it apart from temperature", async () => {
  const { toFit } = await import("./outreach");
  expect(["Good", "good fit", "Fine", "ok", "Poor fit", "", "?"].map(toFit)).toEqual(["good", "good", "fine", "fine", "poor", null, null]);
  const { rows } = parseLeadsCsv("Company,Temperature,Fit\nExample Cold But Good,Cold,Good fit\n");
  expect(rows[0]).toMatchObject({ temperature: "cold", fit: "good" });
});
