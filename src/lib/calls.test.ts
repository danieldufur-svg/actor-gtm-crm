import { expect, it } from "vitest";
import { formatPhone, isCallOutcome, stageAfterCall, summarizeCalls, telHref } from "./calls";

it("summarises a contact's calls", () => {
  expect(summarizeCalls([])).toMatchObject({ count: 0, status: "not_called", reach: "not_contacted" });
  const s = summarizeCalls([
    { occurredAt: new Date("2026-12-01"), outcome: "no_answer" },
    { occurredAt: new Date("2026-12-09"), outcome: "callback" },
    { occurredAt: new Date("2026-12-05"), outcome: "voicemail" },
  ]);
  expect(s).toMatchObject({ count: 3, lastOutcome: "callback", status: "called", reach: "talked" });
});

it("tells 'reached out' apart from 'talked' across calls, emails and gift baskets", () => {
  const tried = summarizeCalls([
    { occurredAt: new Date("2026-12-01"), outcome: "sent", kind: "gift_basket" },
    { occurredAt: new Date("2026-12-03"), outcome: "voicemail", kind: "call" },
  ]);
  expect(tried).toMatchObject({ reach: "reached_out", lastKind: "call" });
  const replied = summarizeCalls([{ occurredAt: new Date("2026-12-02"), outcome: "replied", kind: "email" }]);
  expect(replied.reach).toBe("talked");
  expect(stageAfterCall("sourced", "replied")).toBe("contacted");
  expect(stageAfterCall("sourced", "sent")).toBe("sourced");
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

it("describes when a company was last contacted", async () => {
  const { lastContactedText } = await import("./calls");
  const ago = () => "3 d ago";
  expect(lastContactedText(null, ago)).toBe("Not contacted yet");
  expect(lastContactedText({ at: new Date(), kind: "call", contactName: "Sam Rivera" }, ago)).toBe("Last contacted 3 d ago · call with Sam Rivera");
  expect(lastContactedText({ at: new Date(), kind: "gift_basket", contactName: null }, ago)).toBe("Last contacted 3 d ago · gift basket");
});

it("never says 'not contacted' for a company already past the first stage", async () => {
  const { contactedLine, sampleContactDaysAgo } = await import("./calls");
  const ago = () => "3 d ago";
  expect(contactedLine(null, "sourced", ago)).toBe("Not contacted yet");
  expect(contactedLine(null, "site_visit", ago)).toBe("Contacted · no date logged");
  expect(contactedLine(null, "quoted", ago)).toBe("Contacted · no date logged");
  expect(contactedLine({ at: new Date(), kind: "call", contactName: "Ana" }, "closed", ago)).toBe("Last contacted 3 d ago · call with Ana");
  const d = sampleContactDaysAgo("site_visit", "Delta Valley Grading");
  expect(d).toBeGreaterThanOrEqual(14);
  expect(d).toBeLessThanOrEqual(24);
  expect(sampleContactDaysAgo("site_visit", "Delta Valley Grading")).toBe(d); // stable across deploys
});
