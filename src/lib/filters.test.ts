import { describe, expect, it } from "vitest";
import { facetCounts, hotFirst, filterQuery, matchesFilter, parseFilter, toggleValue, type FilterableCard, type FilterKey } from "./filters";

const card = (o: Partial<FilterableCard>): FilterableCard => ({
  source: "manual_import", category: null, outreachMedium: null, type: "contractor", companySize: null, temperature: null, fitTag: null, qualified: false, ...o,
});
const options: Record<FilterKey, string[]> = {
  source: ["permit", "enr_top_400"], category: ["petroleum", "data_centers"], medium: ["walk_in", "cold_call"], ctype: ["general_contractor"],
  size: ["1–10", "500+"], temp: ["hot"], fit: ["good", "poor"], qualified: ["yes", "no"],
};

describe("filters", () => {
  it("parses comma lists and drops unknown values", () => {
    expect(parseFilter({ medium: "walk_in,cold_call,bogus", fit: "good", size: "500+" }, options)).toEqual({ medium: ["walk_in", "cold_call"], fit: ["good"], size: ["500+"] });
  });
  it("ORs within a group and ANDs across groups", () => {
    const f = { medium: ["walk_in", "cold_call"], fit: ["good"] };
    expect(matchesFilter(card({ outreachMedium: "walk_in", fitTag: "good" }), f)).toBe(true);
    expect(matchesFilter(card({ outreachMedium: "cold_call", fitTag: "good" }), f)).toBe(true);
    expect(matchesFilter(card({ outreachMedium: "cold_call", fitTag: "poor" }), f)).toBe(false);
    expect(matchesFilter(card({ outreachMedium: null, fitTag: "good" }), f)).toBe(false);
  });
  it("filters on qualified and company size", () => {
    expect(matchesFilter(card({ qualified: true }), { qualified: ["yes"] })).toBe(true);
    expect(matchesFilter(card({ companySize: "1–10" }), { size: ["500+"] })).toBe(false);
  });
  it("counts each option given the other groups", () => {
    const cards = [card({ source: "permit", fitTag: "good" }), card({ source: "enr_top_400", category: "petroleum", fitTag: "good" }), card({ source: "enr_top_400", fitTag: "poor" })];
    expect(facetCounts(cards, { fit: ["good"] }, "source")).toEqual({ permit: 1, enr_top_400: 1 });
    expect(facetCounts(cards, { fit: ["good"] }, "fit")).toEqual({ good: 2, poor: 1 });
  });
  it("toggles values and builds the query", () => {
    let f = toggleValue({}, "medium", "walk_in");
    f = toggleValue(f, "medium", "cold_call");
    expect(filterQuery(f)).toBe("medium=walk_in%2Ccold_call");
    f = toggleValue(f, "medium", "walk_in");
    expect(f).toEqual({ medium: ["cold_call"] });
    expect(toggleValue(f, "medium", null)).toEqual({});
  });
});

it("puts hot leads first and keeps the rest in order", () => {
  const cards = [{ n: 1, temperature: null }, { n: 2, temperature: "cold" }, { n: 3, temperature: "hot" }, { n: 4, temperature: "warm" }, { n: 5, temperature: "hot" }];
  expect(hotFirst(cards).map((c) => c.n)).toEqual([3, 5, 4, 2, 1]);
});
