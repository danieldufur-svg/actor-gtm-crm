import { expect, it } from "vitest";
import { builtInCallNotes, fleetSizeFrom } from "./call-notes";

const GOOD = `Speaker 0: Hi, this is Dan calling about autonomy kits for excavators.
Speaker 1: Sure. We run twelve excavators and a couple of loaders out of the Hayward yard.
Speaker 0: Would a demo on one machine be useful?
Speaker 1: Yeah, I'm interested. Can you come out for a site visit Tuesday at 10am? And send pricing.`;

it("pulls fleet size from how people actually say it", () => {
  expect(fleetSizeFrom("we run twelve excavators")).toBe(12);
  expect(fleetSizeFrom("about 9 machines and 3 loaders")).toBe(9);
  expect(fleetSizeFrom("we have 4 compact excavators")).toBe(4);
  expect(fleetSizeFrom("call me at 510")).toBeNull();
});

it("turns a good call into a booked meeting with a next step", () => {
  const n = builtInCallNotes(GOOD);
  expect(n).toMatchObject({ outcome: "meeting_booked", fleetSize: 12, temperature: "hot", nextStep: "Book the site visit they asked for", engine: "built-in" });
  expect(n.summary).toMatch(/Interested\. Runs about 12 machines/);
  expect(n.keyPoints.join(" ")).toMatch(/twelve excavators/);
});

it("recognises voicemail and a not-interested call", () => {
  expect(builtInCallNotes("Hi, you've reached Bayview. Please leave a message after the tone.").outcome).toBe("voicemail");
  const no = builtInCallNotes("Speaker 1: Thanks but we're not interested, please take us off your list.");
  expect(no).toMatchObject({ outcome: "not_interested", temperature: "cold", nextStep: null });
});
