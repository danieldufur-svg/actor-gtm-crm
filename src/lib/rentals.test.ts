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

it("knows the sales pipeline and where each company sits", async () => {
  const { isPipeline, isStageOf, pipelineStageOf, salesQuietDays, stageLabelOf } = await import("./rentals");
  expect(isPipeline("sales")).toBe(true);
  expect(isStageOf("sales", "proposal")).toBe(true);
  expect(isStageOf("sales", "on_rent")).toBe(false);
  expect(stageLabelOf("sales", "proposal")).toBe("Proposal sent");
  const base = { stage: "contacted", rentalStage: "inquiry", salesStage: "negotiation" };
  expect(pipelineStageOf({ ...base, pipeline: "sales" })).toBe("negotiation");
  expect(pipelineStageOf({ ...base, pipeline: "rental" })).toBe("inquiry");
  expect(pipelineStageOf({ ...base, pipeline: "demo" })).toBe("contacted");
  const now = new Date("2026-12-18T12:00:00Z");
  expect(salesQuietDays("proposal", new Date("2026-12-01T12:00:00Z"), now)).toBe(17);
  expect(salesQuietDays("won", new Date("2026-12-01T12:00:00Z"), now)).toBeNull();
});
