import { describe, expect, it } from "vitest";
import { planDrafts, RULES, type AccountSnapshot, type DraftLike, type RuleId } from "./automations";
import { gmailComposeUrl, machinesLine, renderTemplate } from "./sequences";

const now = new Date("2026-12-18T12:00:00Z");
const day = (n: number) => new Date(now.getTime() - n * 86_400_000);
const all = new Set<RuleId>(RULES.map((r) => r.id));
const acct = (o: Partial<AccountSnapshot>): AccountSnapshot => ({ id: "a", pipeline: "demo", stage: "sourced", temperature: null, lastTouchAt: null, createdAt: day(1), contactId: "c", ...o });
const draft = (o: Partial<DraftLike>): DraftLike => ({ accountId: "a", sequenceId: "intro", step: 1, status: "draft", sentAt: null, createdAt: day(1), ...o });

describe("planDrafts", () => {
  it("starts the intro for a new lead", () => {
    expect(planDrafts([acct({})], [], all, now)).toEqual([{ accountId: "a", contactId: "c", rule: "new_lead_intro", sequenceId: "intro", step: 1 }]);
  });
  it("waits until step 1 is sent and 3 days pass", () => {
    expect(planDrafts([acct({})], [draft({})], all, now)).toEqual([]);
    expect(planDrafts([acct({})], [draft({ status: "sent", sentAt: day(1) })], all, now)).toEqual([]);
    expect(planDrafts([acct({})], [draft({ status: "sent", sentAt: day(3) })], all, now)[0]).toMatchObject({ step: 2 });
  });
  it("stops after the last step", () => {
    expect(planDrafts([acct({})], [draft({ step: 3, status: "sent", sentAt: day(30) })], all, now)).toEqual([]);
  });
  it("drafts a site-visit email for hot leads, once", () => {
    expect(planDrafts([acct({ temperature: "hot" })], [], all, now)[0]).toMatchObject({ rule: "hot_site_visit" });
    expect(planDrafts([acct({ temperature: "hot", stage: "contacted" })], [draft({ sequenceId: "hot_site_visit" })], all, now)).toEqual([]);
  });
  it("checks in on quiet deals at most monthly", () => {
    const quiet = acct({ stage: "contacted", lastTouchAt: day(15) });
    expect(planDrafts([quiet], [], all, now)[0]).toMatchObject({ rule: "quiet_revive" });
    expect(planDrafts([quiet], [draft({ sequenceId: "revive", createdAt: day(10) })], all, now)).toEqual([]);
    expect(planDrafts([acct({ stage: "contacted", lastTouchAt: day(5) })], [], all, now)).toEqual([]);
  });
  it("runs the dealer sequence on sales prospects", () => {
    expect(planDrafts([acct({ pipeline: "sales", stage: "prospect", type: "dealer" })], [], all, now)[0]).toMatchObject({ sequenceId: "dealer", step: 1 });
    expect(planDrafts([acct({ pipeline: "sales", stage: "prospect", type: "general_contractor" })], [], all, now)[0]).toMatchObject({ sequenceId: "intro", step: 1 });
  });
  it("respects switched-off rules", () => {
    expect(planDrafts([acct({})], [], new Set<RuleId>(["hot_site_visit"]), now)).toEqual([]);
  });
});

describe("templates", () => {
  it("fills merge fields with fallbacks", () => {
    const t = renderTemplate("Hi {first_name}, {company}{machines_clause}.{unknown}", { company: "Acme", firstName: "Jo Smith", machines: "2 excavators" });
    expect(t).toBe("Hi Jo, Acme, like your 2 excavators.{unknown}");
    expect(renderTemplate("Hi {first_name}{machines_clause}", { company: "Acme" })).toBe("Hi there");
  });
  it("summarises machines", () => {
    expect(machinesLine(["Excavator", "Excavator", "Wheel loader", "Forklift", null])).toBe("2 excavators and 1 wheel loader");
    expect(machinesLine(["Forklift"])).toBeNull();
  });
  it("builds a Gmail compose link", () => {
    expect(gmailComposeUrl("a@b.co", "Hi", "x y")).toBe("https://mail.google.com/mail/?view=cm&fs=1&su=Hi&body=x+y&to=a%40b.co");
  });
});
