/**
 * Clay-style enrichment columns. Each column fills one value per company. The mock versions here
 * work offline from what the CRM already knows and are labelled Mock in the UI; live versions call
 * Hunter (website, email pattern) and Anthropic (research, first line) when their keys are set
 * (src/integrations/enrich/).
 */

export const ENRICH_COLUMNS = [
  { id: "website", label: "Website", live: "Hunter", hint: "Company domain" },
  { id: "email_pattern", label: "Email pattern", live: "Hunter", hint: "How their emails are formed" },
  { id: "fleet_estimate", label: "Fleet estimate", live: "CRM data", hint: "Rough machine count" },
  { id: "research", label: "Research", live: "Claude", hint: "Why they'd want autonomy" },
  { id: "first_line", label: "First line", live: "Claude", hint: "Personal opener for emails" },
] as const;
export type EnrichField = (typeof ENRICH_COLUMNS)[number]["id"];
export const isEnrichField = (v: unknown): v is EnrichField => ENRICH_COLUMNS.some((c) => c.id === v);

export type EnrichInput = {
  name: string;
  city: string | null;
  category: string | null; // label, e.g. "Petroleum"
  type: string | null; // label, e.g. "General contractor"
  companySize: string | null;
  machineKinds: (string | null)[];
  fleetSize: number | null;
  latestComment: string | null;
  pipeline: string;
};

const STOP = /\b(inc|llc|l\.?l\.?c|co|corp|corporation|company|ltd|group|the|holdings|of|and|&)\b\.?/gi;

/** "The Whiting-Turner Contracting Co." → "whitingturnercontracting.com" (a guess until checked). */
export function guessDomain(name: string): string {
  const core = name.replace(/\(.*?\)/g, " ").replace(STOP, " ").toLowerCase().replace(/[^a-z0-9]+/g, "");
  return `${core || "company"}.com`;
}

export function mockEmailPattern(domain: string): string {
  return `{first}.{last}@${domain}`;
}

/** Machines logged beat fleet size; otherwise a range from the size band. */
export function fleetEstimate(i: Pick<EnrichInput, "machineKinds" | "fleetSize" | "companySize" | "type">): string {
  if (i.machineKinds.length > 0) return `${i.machineKinds.length} logged`;
  if (i.fleetSize) return `~${i.fleetSize} machines`;
  const dealer = /dealer|rent/i.test(i.type ?? "");
  const bands: Record<string, string> = dealer
    ? { "1–10": "5–20", "11–50": "20–80", "51–200": "80–300", "201–500": "300–1,000", "500+": "1,000+" }
    : { "1–10": "1–5", "11–50": "5–20", "51–200": "20–60", "201–500": "60–150", "500+": "150+" };
  return i.companySize && bands[i.companySize] ? `${bands[i.companySize]} (from size)` : "unknown";
}

function why(i: EnrichInput): string {
  const cat = (i.category ?? "").toLowerCase();
  if (/petroleum/.test(cat)) return "Plant and pipeline sites have long, repetitive earthmoving phases (pads, trenches, backfill) in remote spots where operators are hard to staff.";
  if (/data center/.test(cat)) return "Data center campuses mean months of mass grading and trenching on a tight schedule, with the same cut-and-load cycles every day.";
  if (/warehouse/.test(cat)) return "Yards and distribution sites move the same material in the same loops all day.";
  if (/dealer|rent/i.test(i.type ?? "")) return "A dealer or rental fleet can put autonomy on many machines at once and sell it to customers who can't find operators.";
  return "Earthwork crews repeat the same dig, load and haul cycles, and skilled operators are the bottleneck.";
}

export function mockResearch(i: EnrichInput): string {
  const where = i.city ? ` based in ${i.city}` : "";
  const what = [i.category, i.type].filter(Boolean).join(" · ");
  return `${i.name}${where}${what ? ` (${what})` : ""}. ${why(i)}`;
}

export function mockFirstLine(i: EnrichInput): string {
  const cat = (i.category ?? "").toLowerCase();
  const place = i.city ? ` around ${i.city.split(",")[0]}` : "";
  if (i.machineKinds.length > 0) return `Saw that ${i.name} runs ${i.machineKinds.length} machines${place}, so I wanted to share something that could keep more of them working each shift.`;
  if (/petroleum/.test(cat)) return `${i.name}'s plant and pipeline work${place} involves a lot of repetitive earthmoving, which is exactly where autonomy pays off first.`;
  if (/data center/.test(cat)) return `With the data center build-out${place}, I imagine ${i.name} is moving a lot of dirt on tight schedules.`;
  if (/dealer|rent/i.test(i.type ?? "")) return `${i.name} puts more machines to work than almost anyone${place}, so I thought you'd be the right people to ask.`;
  return `I came across ${i.name}'s work${place} and had an idea for your excavators and loaders.`;
}

/** The prompt sent to Claude for live research / first lines. Facts only from the CRM. */
export function aiPrompt(field: "research" | "first_line", i: EnrichInput): string {
  const facts = [
    `Company: ${i.name}`,
    i.city && `Location: ${i.city}`,
    i.category && `Category: ${i.category}`,
    i.type && `Type: ${i.type}`,
    i.companySize && `Employees: ${i.companySize}`,
    i.machineKinds.length && `Machines logged: ${i.machineKinds.filter(Boolean).join(", ")}`,
    i.latestComment && `Latest note: ${i.latestComment}`,
  ].filter(Boolean).join("\n");
  const ask = field === "research"
    ? "In 2 sentences, say why this company might want retrofit autonomy for excavators and wheel loaders (repetitive dig/load/haul work, operator shortages). Use only the facts given; don't invent numbers."
    : "Write one friendly, specific opening sentence for a cold email from someone at Actor (retrofit autonomy for excavators and wheel loaders) to this company. Use only the facts given; no flattery, no invented facts, under 30 words.";
  return `${ask}\n\n${facts}`;
}
