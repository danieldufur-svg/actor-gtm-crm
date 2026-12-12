/**
 * How likely is a permit to put an excavator or loader on site?
 * Tuned against real SF / San José records (see src/integrations/permits/fixtures).
 * Keyword search alone is noisy: the priciest SF matches are interior remodels with
 * "selective demolition", and some permits say "no excavation" outright.
 */

export const LEAD_THRESHOLD = 45;
export const WATCH_THRESHOLD = 25;

export type PermitForScoring = {
  description: string;
  workType?: string | null; // e.g. San José WORKDESCRIPTION
  subtype?: string | null;
  valuation?: number | null;
};

export type PermitScore = { score: number; tier: "lead" | "watch" | "low"; reasons: string[] };

// Phrases that cancel a positive signal; removed from the text before positives are matched.
const NEGATED =
  /\bno (new )?(concrete )?(excavation|grading|foundations?|demolition|soil disturbance)\b/g;

const POSITIVE: [RegExp, number, string][] = [
  [/\b(mass |rough |initial |site )?grading\b/, 35, "grading"],
  [/\bexcavat(e|ed|ion|ing)\b/, 30, "excavation"],
  [/\bshoring\b/, 30, "shoring"],
  [/\bsoil\b/, 10, "soil work"],
  [/\btrench(ing|es)?\b/, 25, "trenching"],
  [/\bunderground utilit/, 20, "underground utilities"],
  [/\bsite ?work\b/, 20, "site work"],
  [/\bretaining wall/, 15, "retaining wall"],
  [/\b(swimming )?pool\b/, 10, "pool"],
  [/\bnew (concrete )?foundations?\b/, 15, "new foundation"],
  [/\bvacant lot\b/, 10, "vacant lot"],
  [/\bdemolition\b|\bdemolish\b/, 15, "demolition"],
];

const NEGATIVE: [RegExp, number, string][] = [
  [/\binterior\b|\bnon-?structural\b|\bnon-?load bearing\b/, -30, "interior / non-structural"],
  [/\btenant improvement\b|\bt\.?i\.?\b/, -25, "tenant improvement"],
  [/\bwindows?\b|\breroof\b|\bphotovoltaic\b|\bsolar\b|\bsub-?trades\b/, -30, "trade-only work"],
  [/\bbolting\b|\bseismic retrofit\b|\bbrace\b/, -20, "seismic retrofit"],
  [/\bjadu\b|\bgarage conversion\b|\bconvert (1\/f )?garage\b/, -15, "conversion, little ground work"],
];

export function scorePermit(p: PermitForScoring): PermitScore {
  const raw = `${p.description} ${p.subtype ?? ""}`.toLowerCase();
  const reasons: string[] = [];
  let score = 0;

  const negated = raw.match(NEGATED);
  if (negated) reasons.push(`says ${negated.map((n) => `"${n}"`).join(", ")}`);
  const text = raw.replace(NEGATED, " ");

  if (/new construction/i.test(p.workType ?? "")) {
    score += 25;
    reasons.push("new construction");
  }
  for (const [re, pts, label] of POSITIVE) {
    if (re.test(text)) {
      score += pts;
      reasons.push(label);
    }
  }
  for (const [re, pts, label] of NEGATIVE) {
    if (re.test(text)) {
      score += pts;
      reasons.push(label);
    }
  }

  const v = p.valuation ?? 0;
  if (v >= 1_000_000) score += 20;
  else if (v >= 250_000) score += 12;
  else if (v >= 50_000) score += 5;
  else if (v > 0 && v < 15_000) score -= 10;
  if (v > 0) reasons.push(`$${formatK(v)} valuation`);

  score = Math.max(0, Math.min(100, score));
  const tier = score >= LEAD_THRESHOLD ? "lead" : score >= WATCH_THRESHOLD ? "watch" : "low";
  return { score, tier, reasons };
}

/** Several qualifying permits from one builder is a stronger signal than any single one. */
export function accountScore(permitScores: number[]): number {
  if (permitScores.length === 0) return 0;
  const best = Math.max(...permitScores);
  const multi = Math.min(20, 5 * (permitScores.filter((s) => s >= WATCH_THRESHOLD).length - 1));
  return Math.min(100, best + Math.max(0, multi));
}

function formatK(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (v >= 1_000) return `${Math.round(v / 1_000)}k`;
  return String(Math.round(v));
}
