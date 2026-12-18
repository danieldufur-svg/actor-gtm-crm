import { expect, it } from "vitest";
import { fitSummary, isActorMachine, machineHint, QUALIFICATION_CRITERIA, toQualification } from "./qualification";

it("keeps only known questions and yes/no answers", () => {
  expect(toQualification({ repetitive: "yes", actor_machines: "no", bogus: "yes", multi_machine: "maybe" })).toEqual({ repetitive: "yes", actor_machines: "no" });
  expect(toQualification(null)).toEqual({});
  expect(toQualification("nope")).toEqual({});
});

it("counts met, failed and unanswered questions", () => {
  expect(fitSummary({ repetitive: "yes", actor_machines: "yes", decision_maker: "no" })).toEqual({ met: 2, failed: 1, unknown: QUALIFICATION_CRITERIA.length - 3, total: QUALIFICATION_CRITERIA.length });
});

it("recognises excavators and wheel loaders from logged machines", () => {
  expect(isActorMachine({ kind: "excavator", make: "CAT", model: "336" })).toBe(true);
  expect(isActorMachine({ make: "Komatsu", model: "WA380 wheel loader" })).toBe(true);
  expect(isActorMachine({ kind: "forklift", make: "Toyota", model: "8FGU25" })).toBe(false);
  expect(machineHint([])).toBeNull();
  expect(machineHint([{ kind: "excavator", make: "Deere", model: "210G" }, { kind: "forklift", make: "Toyota", model: "8FGU25" }])).toBe("1 of 2 logged machines fit: Deere 210G");
});

it("keeps site qualification separate from the lead fit score", async () => {
  const { SITE_QUALIFICATION_CRITERIA, isCriterion } = await import("./qualification");
  expect(isCriterion("open_to_install")).toBe(true);
  const q = toQualification({ repetitive: "yes", operator_data: "yes", open_to_install: "yes", open_to_purchase: "no" });
  expect(fitSummary(q)).toMatchObject({ met: 1, failed: 0, total: QUALIFICATION_CRITERIA.length });
  expect(fitSummary(q, SITE_QUALIFICATION_CRITERIA)).toEqual({ met: 2, failed: 1, unknown: 0, total: 3 });
});

it("reads a pasted machine list", async () => {
  const { parseMachineLines } = await import("./qualification");
  expect(parseMachineLines("Excavator, Cat 336\nWheel loader, Cat 950 GC\n\nCat 262D3 x3\n2 × John Deere 210G\nnonsense", { kind: undefined })).toEqual([
    { kind: "Excavator", make: "Cat", model: "336", quantity: 1 },
    { kind: "Wheel loader", make: "Cat", model: "950 GC", quantity: 1 },
    { kind: null, make: "Cat", model: "262D3", quantity: 3 },
    { kind: null, make: "John Deere", model: "210G", quantity: 2 },
  ]);
  expect(parseMachineLines("320 GC", { make: "Cat", kind: "Excavator" })).toEqual([{ kind: "Excavator", make: "Cat", model: "320 GC", quantity: 1 }]);
});
