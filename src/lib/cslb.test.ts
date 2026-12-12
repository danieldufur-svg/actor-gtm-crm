import { expect, it } from "vitest";
import { heavyEquipmentScore, parseClasses, parseCslbRows } from "./cslb";
import { companyPart, displayName, looksLikeBusiness, nameKey } from "./business-name";

it("parses class lists in the formats CSLB exports use", () => {
  expect(parseClasses("A| C12 |C-8")).toEqual(["A", "C-12", "C-8"]);
  expect(parseClasses("B, C-27")).toEqual(["B", "C-27"]);
  expect(parseClasses(null)).toEqual([]);
});

it("scores earthwork classes above building-only licenses", () => {
  expect(heavyEquipmentScore(["A", "C-12"]).score).toBe(70);
  expect(heavyEquipmentScore(["B"]).score).toBe(5);
  expect(heavyEquipmentScore(["C-10"])).toEqual({ score: 0, matched: [] });
});

it("maps CSLB list columns by alias and reports the rest", () => {
  const { licenses, unmapped, skipped } = parseCslbRows([
    { LicenseNo: "0588872", BusinessName: "EXAMPLE GRADING INC", City: "HAYWARD", County: "ALAMEDA", BusinessPhone: "(510) 555-0100", PrimaryStatus: "CLEAR", "Classifications(s)": "A| C12", ExpirationDate: "06/30/2027", BondAmount: "25000" },
    { LicenseNo: "", BusinessName: "No number" },
  ]);
  expect(skipped).toBe(1);
  expect(licenses[0]).toMatchObject({
    licenseNumber: "0588872",
    county: "ALAMEDA",
    classifications: ["A", "C-12"],
    expiresOn: "2027-06-30",
  });
  expect(unmapped).toEqual(["BondAmount"]);
  expect(() => parseCslbRows([{ Foo: "1" }])).toThrow(/license number and business name/);
});

it("business-name helpers", () => {
  expect(nameKey("Clune Construction Company L P")).toBe(nameKey("CLUNE CONSTRUCTION CO."));
  expect(companyPart("NILSENE BUILDER, INC.  Some Person")).toBe("NILSENE BUILDER, INC");
  expect(companyPart("[HOMEOWNER]")).toBeNull();
  expect(displayName("NILSENE BUILDER, INC")).toBe("Nilsene Builder, Inc");
  expect(displayName("Mueller Nicholls Inc")).toBe("Mueller Nicholls Inc");
  expect(looksLikeBusiness("EDENBRIDGE HOMES")).toBe(true);
  expect(looksLikeBusiness("Jane Q Public")).toBe(false);
});
