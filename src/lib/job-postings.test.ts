import { expect, it } from "vitest";
import { boardFromUrl, classifyJobTitle, isBayArea } from "./job-postings";

it("sorts job titles into operator vs GC openings", () => {
  expect(classifyJobTitle("Forklift Driver - Night Shift")).toBe("operator");
  expect(classifyJobTitle("Class B Loader Operator")).toBe("operator");
  expect(classifyJobTitle("Heavy Equipment Operator (Excavator)")).toBe("operator");
  expect(classifyJobTitle("Construction Superintendent")).toBe("gc");
  expect(classifyJobTitle("Assistant Project Manager - Commercial")).toBe("gc");
  expect(classifyJobTitle("Grading Foreman")).toBe("gc");
  expect(classifyJobTitle("Forklift Operator / Foreman")).toBe("operator");
  expect(classifyJobTitle("Administrative Assistant")).toBeNull();
  expect(classifyJobTitle("Delivery Driver")).toBeNull();
});

it("recognises Bay Area cities and job boards", () => {
  expect(isBayArea("Hayward, CA")).toBe(true);
  expect(isBayArea("South San Francisco")).toBe(true);
  expect(isBayArea("Sacramento")).toBe(false);
  expect(boardFromUrl("https://www.indeed.com/viewjob?jk=abc")).toBe("Indeed");
  expect(boardFromUrl("https://sfbay.craigslist.org/eby/trd/d/x.html")).toBe("Craigslist");
  expect(boardFromUrl("not a url")).toBeNull();
});
