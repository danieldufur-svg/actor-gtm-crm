/**
 * Trigger rules: "when X happens, draft Y". Pure planning: given the CRM's state and the drafts
 * already written, decide which new drafts are due. src/integrations/automations/run.ts writes them.
 * Nothing is ever sent; drafts wait in the Outbox for you.
 */
import { sequenceById } from "./sequences";

export const RULES = [
  { id: "new_lead_intro", label: "New lead → intro sequence", sequence: "intro", description: "Sourced leads on the Demos pipeline (and non-dealer Sales prospects) get step 1 at once; steps 2 and 3 come 3 and 7 days after you send the one before, unless they've moved on." },
  { id: "hot_site_visit", label: "Marked Hot → book the site visit", sequence: "hot_site_visit", description: "When you mark a Sourced or Contacted lead Hot, a site-visit email is drafted." },
  { id: "quiet_revive", label: "Gone quiet 14 days → check in", sequence: "revive", description: "Contacted or Site-visit deals with no real touch for 14 days get a check-in (at most once a month)." },
  { id: "sales_dealer", label: "Sales prospect → dealer sequence", sequence: "dealer", description: "Dealers and rental fleets on the Sales pipeline get the dealer partnership email, and a follow-up 5 days after you send it. Other Sales prospects (like the ENR contractors) get the intro sequence." },
] as const;
export type RuleId = (typeof RULES)[number]["id"];
export const isRuleId = (v: unknown): v is RuleId => RULES.some((r) => r.id === v);

export type DraftLike = { accountId: string; sequenceId: string; step: number; status: string; sentAt: Date | null; createdAt: Date };
export type AccountSnapshot = {
  id: string;
  pipeline: string;
  stage: string; // pipeline-specific stage
  temperature: string | null;
  lastTouchAt: Date | null; // last real (non-system) activity
  createdAt: Date;
  contactId: string | null;
  type?: string | null; // accounts.type: dealers and rental fleets get the dealer sequence
};
export type PlannedDraft = { accountId: string; contactId: string | null; rule: RuleId; sequenceId: string; step: number };

const DAY = 86_400_000;

/** Which drafts to write now. Never repeats a step already drafted for that company. */
export function planDrafts(accts: AccountSnapshot[], drafts: DraftLike[], enabled: Set<RuleId>, now: Date, limit = 200): PlannedDraft[] {
  const byAccount = new Map<string, DraftLike[]>();
  for (const d of drafts) byAccount.set(d.accountId, [...(byAccount.get(d.accountId) ?? []), d]);
  const out: PlannedDraft[] = [];
  const has = (list: DraftLike[], seq: string, step: number) => list.some((d) => d.sequenceId === seq && d.step === step);

  /** Next step of a sequence: step 1 if none yet, else the next once the last was sent long enough ago. */
  const nextStep = (list: DraftLike[], seq: string): number | null => {
    const s = sequenceById(seq);
    if (!s) return null;
    const mine = list.filter((d) => d.sequenceId === seq).sort((a, b) => b.step - a.step);
    if (mine.length === 0) return 1;
    const last = mine[0];
    if (last.step >= s.steps.length || last.status !== "sent" || !last.sentAt) return null;
    const wait = s.steps[last.step].day - s.steps[last.step - 1].day;
    return now.getTime() - last.sentAt.getTime() >= wait * DAY ? last.step + 1 : null;
  };

  for (const a of accts) {
    if (out.length >= limit) break;
    const list = byAccount.get(a.id) ?? [];
    const push = (rule: RuleId, sequenceId: string, step: number) => out.push({ accountId: a.id, contactId: a.contactId, rule, sequenceId, step });

    if (enabled.has("hot_site_visit") && a.pipeline === "demo" && a.temperature === "hot" && (a.stage === "sourced" || a.stage === "contacted") && !has(list, "hot_site_visit", 1)) {
      push("hot_site_visit", "hot_site_visit", 1);
      continue;
    }
    const dealerish = /dealer|fleet_renter|fleet_owner/.test(a.type ?? "");
    if (enabled.has("new_lead_intro") && ((a.pipeline === "demo" && a.stage === "sourced") || (a.pipeline === "sales" && a.stage === "prospect" && !dealerish))) {
      const n = nextStep(list, "intro");
      if (n) { push("new_lead_intro", "intro", n); continue; }
    }
    if (enabled.has("sales_dealer") && a.pipeline === "sales" && a.stage === "prospect" && dealerish) {
      const n = nextStep(list, "dealer");
      if (n) { push("sales_dealer", "dealer", n); continue; }
    }
    if (enabled.has("quiet_revive") && a.pipeline === "demo" && (a.stage === "contacted" || a.stage === "site_visit")) {
      const touched = a.lastTouchAt ?? a.createdAt;
      const recentRevive = list.some((d) => d.sequenceId === "revive" && now.getTime() - d.createdAt.getTime() < 30 * DAY);
      if (now.getTime() - touched.getTime() >= 14 * DAY && !recentRevive) push("quiet_revive", "revive", 1);
    }
  }
  return out;
}
