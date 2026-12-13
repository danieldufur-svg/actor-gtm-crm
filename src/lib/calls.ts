/** Ways you reach out to a person. Each is stored as an activity of that kind. */
export const OUTREACH_KINDS = [
  { id: "call", label: "Call", medium: "cold_call" },
  { id: "email", label: "Cold email", medium: "cold_email" },
  { id: "gift_basket", label: "Gift basket", medium: "gift_basket" },
  { id: "job_application", label: "Via job posting", medium: "job_application" },
] as const;
export type OutreachKind = (typeof OUTREACH_KINDS)[number]["id"];
export const OUTREACH_KIND_IDS = OUTREACH_KINDS.map((k) => k.id) as OutreachKind[];
export const isOutreachKind = (v: unknown): v is OutreachKind => OUTREACH_KINDS.some((k) => k.id === v);
export const outreachKindLabel = (id?: string | null) => OUTREACH_KINDS.find((k) => k.id === id)?.label ?? null;

/** Outreach outcomes. Add one here and it shows up in the form and filters. */
export const CALL_OUTCOMES = [
  { id: "connected", label: "Connected", tone: "good" },
  { id: "meeting_booked", label: "Meeting booked", tone: "good" },
  { id: "callback", label: "Call back", tone: "pending" },
  { id: "voicemail", label: "Left voicemail", tone: "pending" },
  { id: "no_answer", label: "No answer", tone: "pending" },
  { id: "not_interested", label: "Not interested", tone: "bad" },
  { id: "wrong_number", label: "Wrong number", tone: "bad" },
  { id: "sent", label: "Sent / delivered", tone: "pending" },
  { id: "replied", label: "Replied", tone: "good" },
] as const;

/** Outcomes that mean you actually heard back from the person. */
const TALKED = new Set(["connected", "meeting_booked", "callback", "not_interested", "replied"]);

export type CallOutcome = (typeof CALL_OUTCOMES)[number]["id"];
export type CallTone = (typeof CALL_OUTCOMES)[number]["tone"];

export const isCallOutcome = (v: unknown): v is CallOutcome => CALL_OUTCOMES.some((o) => o.id === v);
export const outcomeLabel = (id?: string | null) => CALL_OUTCOMES.find((o) => o.id === id)?.label ?? null;
export const outcomeTone = (id?: string | null): CallTone | null => CALL_OUTCOMES.find((o) => o.id === id)?.tone ?? null;

export type CallStatus = "not_called" | "called";

/** not_contacted: nothing logged · reached_out: tried, no answer yet · talked: they responded */
export type ReachStatus = "not_contacted" | "reached_out" | "talked";

export const REACH_LABEL: Record<ReachStatus, string> = {
  not_contacted: "Not contacted yet",
  reached_out: "Reached out, no reply",
  talked: "Talked",
};

export type CallSummary = {
  count: number;
  lastAt: Date | null;
  lastOutcome: string | null;
  lastKind: string | null;
  status: CallStatus;
  reach: ReachStatus;
};

/** Roll a contact's outreach (calls, emails, gift baskets) up into what the lists show. */
export function summarizeCalls(calls: { occurredAt: Date; outcome: string | null; kind?: string | null }[]): CallSummary {
  if (calls.length === 0)
    return { count: 0, lastAt: null, lastOutcome: null, lastKind: null, status: "not_called", reach: "not_contacted" };
  const last = calls.reduce((a, b) => (b.occurredAt > a.occurredAt ? b : a));
  const talked = calls.some((c) => c.outcome && TALKED.has(c.outcome));
  return {
    count: calls.length,
    lastAt: last.occurredAt,
    lastOutcome: last.outcome,
    lastKind: last.kind ?? "call",
    status: "called",
    reach: talked ? "talked" : "reached_out",
  };
}

/** Pipeline effect of a logged call: a first real conversation moves Sourced → Contacted. */
export function stageAfterCall(stage: string, outcome: CallOutcome): string {
  return stage === "sourced" && TALKED.has(outcome) ? "contacted" : stage;
}

/** Digits for a tel: link. */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

/** +14155550100 → (415) 555-0100 */
export function formatPhone(p: string | null): string {
  if (!p) return "";
  const m = p.match(/^\+1(\d{3})(\d{3})(\d{4})$/);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : p;
}

/** "Last contacted 3 d ago · call with Sam Rivera" / "Not contacted yet" */
export function lastContactedText(
  last: { at: Date; kind: string; contactName: string | null } | null,
  ago: (d: Date) => string,
): string {
  if (!last) return "Not contacted yet";
  const how = (outreachKindLabel(last.kind) ?? "outreach").toLowerCase();
  return `Last contacted ${ago(last.at)} · ${how}${last.contactName ? ` with ${last.contactName}` : ""}`;
}
