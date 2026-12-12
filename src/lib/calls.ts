/** Call outcomes for the call log. Add one here and it shows up in the form and filters. */
export const CALL_OUTCOMES = [
  { id: "connected", label: "Connected", tone: "good" },
  { id: "meeting_booked", label: "Meeting booked", tone: "good" },
  { id: "callback", label: "Call back", tone: "pending" },
  { id: "voicemail", label: "Left voicemail", tone: "pending" },
  { id: "no_answer", label: "No answer", tone: "pending" },
  { id: "not_interested", label: "Not interested", tone: "bad" },
  { id: "wrong_number", label: "Wrong number", tone: "bad" },
] as const;

export type CallOutcome = (typeof CALL_OUTCOMES)[number]["id"];
export type CallTone = (typeof CALL_OUTCOMES)[number]["tone"];

export const isCallOutcome = (v: unknown): v is CallOutcome => CALL_OUTCOMES.some((o) => o.id === v);
export const outcomeLabel = (id?: string | null) => CALL_OUTCOMES.find((o) => o.id === id)?.label ?? null;
export const outcomeTone = (id?: string | null): CallTone | null => CALL_OUTCOMES.find((o) => o.id === id)?.tone ?? null;

export type CallStatus = "not_called" | "called";

export type CallSummary = { count: number; lastAt: Date | null; lastOutcome: string | null; status: CallStatus };

/** Roll a contact's call activities up into what the contacts list shows. */
export function summarizeCalls(calls: { occurredAt: Date; outcome: string | null }[]): CallSummary {
  if (calls.length === 0) return { count: 0, lastAt: null, lastOutcome: null, status: "not_called" };
  const last = calls.reduce((a, b) => (b.occurredAt > a.occurredAt ? b : a));
  return { count: calls.length, lastAt: last.occurredAt, lastOutcome: last.outcome, status: "called" };
}

/** Pipeline effect of a logged call: a first real conversation moves Sourced → Contacted. */
export function stageAfterCall(stage: string, outcome: CallOutcome): string {
  const reached = outcome === "connected" || outcome === "meeting_booked" || outcome === "callback" || outcome === "not_interested";
  return stage === "sourced" && reached ? "contacted" : stage;
}

/** Digits for a tel: link. */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

/** +14155550100 → (415) 555-0100 */
export function formatPhone(p: string | null): string {
  if (!p) return "";
  const m = p.match(/^\+1(\d{3})(\d{3})(\d{4})$/);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : p;
}
