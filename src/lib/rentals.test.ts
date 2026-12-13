import { expect, it } from "vitest";
import { isPipeline, isRentalStage, rentalQuietDays, rentalStageLabel } from "./rentals";

it("knows the two pipelines and the rental stages", () => {
  expect(isPipeline("demo") && isPipeline("rental")).toBe(true);
  expect(isPipeline("other")).toBe(false);
  expect(isRentalStage("on_rent")).toBe(true);
  expect(isRentalStage("site_visit")).toBe(false);
  expect(rentalStageLabel("quoted")).toBe("Quote sent");
});

it("flags rentals nobody has chased for a week, but not ones already out on rent", () => {
  const now = new Date("2026-12-13T12:00:00Z");
  const tenDaysAgo = new Date("2026-12-03T12:00:00Z");
  expect(rentalQuietDays("quoted", tenDaysAgo, now)).toBe(10);
  expect(rentalQuietDays("on_rent", tenDaysAgo, now)).toBeNull();
  expect(rentalQuietDays("inquiry", new Date("2026-12-10T12:00:00Z"), now)).toBeNull();
});
