/**
 * Qualification checklist on each company page: quick yes / no / don't-know calls on whether
 * a prospect fits Actor. Edit the questions here; answers are stored by `id` in accounts.qualification.
 */

/** Machine types Actor retrofits today. Used to pre-answer "runs machines Actor supports?" from logged machines. */
export const ACTOR_MACHINE_TYPES = ["excavator", "wheel loader"] as const;

/** Lead qualification: is this company a fit for Actor at all? */
export const QUALIFICATION_CRITERIA = [
  { id: "repetitive", label: "Repetitive tasks on the job site?", hint: "Same cycle all day: mass excavation, trenching, loading trucks, moving stockpiles" },
  { id: "actor_machines", label: "Runs machines Actor works on today?", hint: "Excavators or wheel loaders (Actor names the Cat 374 excavator and Cat 950M and 980 loaders)" },
  { id: "operator_shortage", label: "Short on operators?", hint: "Hiring operators, paying overtime, machines sitting idle" },
  { id: "multi_machine", label: "Two or more machines on one site?", hint: "One install pays off across a fleet" },
  { id: "decision_maker", label: "Talking to the decision-maker?", hint: "Owner, ops director or fleet manager" },
  { id: "long_project", label: "Work lined up for 3+ months?", hint: "Long enough to run a pilot" },
] as const;

/** Site qualification: will a deployment on their site work for both sides? */
export const SITE_QUALIFICATION_CRITERIA = [
  { id: "operator_data", label: "Will operator video data be relevant?", hint: "Skilled operators doing work Actor can learn from: repeated digging, loading, trenching" },
  { id: "open_to_install", label: "Is the company open to an install?", hint: "Hardware and cameras going on one of their machines" },
  { id: "open_to_purchase", label: "Is the company open to purchasing a unit in the future?", hint: "After a pilot, would they buy rather than just try" },
] as const;

export const LEAD_QUALIFICATION_CRITERIA = QUALIFICATION_CRITERIA;
const ALL_CRITERIA = [...QUALIFICATION_CRITERIA, ...SITE_QUALIFICATION_CRITERIA];

export type CriterionId = (typeof ALL_CRITERIA)[number]["id"];
export type Answer = "yes" | "no";
export type Qualification = Partial<Record<CriterionId, Answer>>;

export function isCriterion(id: string): id is CriterionId {
  return ALL_CRITERIA.some((c) => c.id === id);
}

/** Read whatever is stored (jsonb, could be anything) into a clean set of answers. */
export function toQualification(raw: unknown): Qualification {
  const out: Qualification = {};
  if (raw && typeof raw === "object") {
    for (const [k, v] of Object.entries(raw)) if (isCriterion(k) && (v === "yes" || v === "no")) out[k] = v;
  }
  return out;
}

export type FitSummary = { met: number; failed: number; unknown: number; total: number };

/** Counts for one checklist (lead qualification by default, which is what cards show as "fit n/6"). */
export function fitSummary(q: Qualification, criteria: readonly { id: CriterionId }[] = QUALIFICATION_CRITERIA): FitSummary {
  const total = criteria.length;
  const met = criteria.filter((c) => q[c.id] === "yes").length;
  const failed = criteria.filter((c) => q[c.id] === "no").length;
  return { met, failed, unknown: total - met - failed, total };
}

/** Does a logged machine look like one Actor works on? Checks kind, then make + model. */
export function isActorMachine(m: { kind?: string | null; make?: string | null; model?: string | null }): boolean {
  const text = `${m.kind ?? ""} ${m.make ?? ""} ${m.model ?? ""}`.toLowerCase();
  return /excavator|wheel ?loader|\bloader\b/.test(text);
}

/** A suggestion for the machines question, from the machines logged on the account (never stored). */
export function machineHint(machines: { kind?: string | null; make?: string | null; model?: string | null }[]): string | null {
  if (machines.length === 0) return null;
  const fits = machines.filter(isActorMachine);
  return fits.length
    ? `${fits.length} of ${machines.length} logged machine${machines.length === 1 ? "" : "s"} fit: ${fits.map((m) => `${m.make} ${m.model}`.trim()).slice(0, 3).join(", ")}`
    : `None of the ${machines.length} logged machine${machines.length === 1 ? "" : "s"} is an excavator or wheel loader`;
}

/** Kinds offered when adding a machine. */
export const MACHINE_KINDS = ["Excavator", "Mini excavator", "Wheel loader", "Skid steer", "Backhoe", "Dozer", "Haul truck", "Forklift", "Other"] as const;
/** Common makes, suggested as you type (any make can be entered). */
export const MACHINE_MAKES = ["Cat", "John Deere", "Komatsu", "Volvo", "Kubota", "Sany", "Kobelco", "Hitachi", "Bobcat", "Case", "Doosan / Develon", "Takeuchi", "Hyundai / HD Hyundai", "Liebherr", "JCB"] as const;

/**
 * Parse a pasted machine list, one per line: "Kind, Make Model" or "Make Model" (kind then
 * guessed from the model), optionally "x3" or "3 ×" for several. Blank and junk lines are skipped.
 */
export function parseMachineLines(text: string, defaults: { make?: string; kind?: string } = {}): { kind: string | null; make: string; model: string; quantity: number }[] {
  const out: { kind: string | null; make: string; model: string; quantity: number }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.trim();
    if (!line) continue;
    let quantity = 1;
    const q = line.match(/^(\d{1,2})\s*[x×]\s+(.*)$/i) || line.match(/^(.*?)\s+[x×]\s*(\d{1,2})$/i);
    if (q) {
      const n = Number(/^\d/.test(q[1]) ? q[1] : q[2]);
      line = (/^\d/.test(q[1]) ? q[2] : q[1]).trim();
      quantity = Math.max(1, Math.min(50, n));
    }
    let kind: string | null = null;
    const comma = line.indexOf(",");
    if (comma > 0) {
      const first = line.slice(0, comma).trim();
      const hit = MACHINE_KINDS.find((k) => k.toLowerCase() === first.toLowerCase());
      if (hit) { kind = hit; line = line.slice(comma + 1).trim(); }
    }
    if (!line) continue;
    const make = MACHINE_MAKES.find((m) => line.toLowerCase().startsWith(m.toLowerCase() + " "));
    const model = make ? line.slice(make.length).trim() : line;
    const finalMake = make ?? defaults.make ?? "";
    if (!finalMake || !model) continue;
    out.push({ kind: kind ?? defaults.kind ?? null, make: finalMake, model, quantity });
  }
  return out;
}
