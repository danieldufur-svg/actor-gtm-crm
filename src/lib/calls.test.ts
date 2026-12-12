import { expect, it } from "vitest";
import { formatPhone, isCallOutcome, stageAfterCall, summarizeCalls, telHref } from "./calls";

it("summarises a contact's calls", () => {
  expect(summarizeCalls([])).toEqual({ count: 0, lastAt: null, lastOutcome: null, status: "not_called" });
  const s = summarizeCalls([
    { occurredAt: new Date("2026-12-01"), outcome: "no_answer" },
    { occurredAt: new Date("2026-12-09"), outcome: "callback" },
    { occurredAt: new Date("2026-12-05"), outcome: "voicemail" },
  ]);
  expect(s).toMatchObject({ count: 3, lastOutcome: "callback", status: "called" });
});

it("moves Sourced to Contacted only when a person was reached", () => {
  expect(stageAfterCall("sourced", "connected")).toBe("contacted");
  expect(stageAfterCall("sourced", "voicemail")).toBe("sourced");
  expect(stageAfterCall("site_visit", "connected")).toBe("site_visit"); // never backwards
});

it("phone helpers and outcome validation", () => {
  expect(formatPhone("+15105550142")).toBe("(510) 555-0142");
  expect(telHref("(510) 555-0142")).toBe("tel:5105550142");
  expect(isCallOutcome("voicemail")).toBe(true);
  expect(isCallOutcome("drop table")).toBe(false);
});
