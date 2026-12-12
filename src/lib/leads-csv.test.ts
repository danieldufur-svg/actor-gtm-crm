import { expect, it } from "vitest";
import { parseLeadsCsv } from "./leads-csv";

it("maps loose spreadsheet headers and normalises values", () => {
  const csv = [
    "Company Name,Category,Lead Source,City,CSLB #,# Machines,Principal,Cell,Notes,Instagram",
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
