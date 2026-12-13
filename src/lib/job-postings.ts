/**
 * Job-opening outreach channel (Bay Area).
 * A company hiring an equipment operator needs machines run right now; a company hiring a
 * superintendent or PM is a general contractor with active jobsites. Either way the posting
 * names a company and gives you a way in (the application / hiring contact).
 */

export const JOB_POSTING_TYPES = [
  { id: "operator", label: "Operator position opening", hint: "forklift, loader, excavator, equipment operator" },
  { id: "gc", label: "GC position opening", hint: "superintendent, project manager, foreman, estimator" },
] as const;
export type JobPostingType = (typeof JOB_POSTING_TYPES)[number]["id"];

export const JOB_BOARDS = ["Indeed", "LinkedIn", "Craigslist", "ZipRecruiter", "Company site", "Other"] as const;

export const isJobPostingType = (v: unknown): v is JobPostingType => JOB_POSTING_TYPES.some((t) => t.id === v);
export const jobTypeLabel = (id?: string | null) => JOB_POSTING_TYPES.find((t) => t.id === id)?.label ?? null;

const OPERATOR =
  /\b(forklift|fork lift|reach truck|order picker|pallet jack|loader|excavator|backhoe|skid ?steer|bobcat|dozer|bulldozer|grader|heavy equipment|equipment operator|machine operator|telehandler|crane operator|operating engineer|yard (driver|hostler))\b/i;
const GC =
  /\b(superintendent|super\b|project manager|assistant project manager|\bapm\b|project engineer|foreman|forman|site manager|construction manager|general contractor|estimator|field engineer)\b/i;

/**
 * Guess the posting type from its title. Operator wins when both match
 * ("Forklift Operator / Foreman" is still a machine seat to fill). Unknown → null, so a
 * person decides instead of the CRM guessing.
 */
export function classifyJobTitle(title: string): JobPostingType | null {
  if (OPERATOR.test(title)) return "operator";
  if (GC.test(title)) return "gc";
  return null;
}

/** Bay Area counties' main cities, for a quick "is this local?" check on imported rows. */
const BAY_AREA = [
  "san francisco", "oakland", "san jose", "fremont", "hayward", "berkeley", "richmond", "concord", "walnut creek",
  "livermore", "pleasanton", "dublin", "san ramon", "san leandro", "union city", "newark", "milpitas", "santa clara",
  "sunnyvale", "mountain view", "palo alto", "redwood city", "san mateo", "south san francisco", "daly city",
  "san carlos", "menlo park", "cupertino", "campbell", "los gatos", "gilroy", "morgan hill", "san rafael", "novato",
  "petaluma", "santa rosa", "napa", "vallejo", "benicia", "fairfield", "antioch", "pittsburg", "brentwood", "martinez",
  "emeryville", "alameda", "burlingame", "san bruno", "foster city", "half moon bay", "tracy",
];

export function isBayArea(city?: string | null): boolean {
  if (!city) return false;
  const c = city.toLowerCase().replace(/,.*$/, "").trim();
  return BAY_AREA.includes(c);
}

/** "https://www.indeed.com/viewjob?jk=…" → "Indeed" */
export function boardFromUrl(url?: string | null): string | null {
  if (!url) return null;
  const host = (() => {
    try {
      return new URL(url).hostname.toLowerCase();
    } catch {
      return "";
    }
  })();
  if (host.includes("indeed")) return "Indeed";
  if (host.includes("linkedin")) return "LinkedIn";
  if (host.includes("craigslist")) return "Craigslist";
  if (host.includes("ziprecruiter")) return "ZipRecruiter";
  return host ? "Company site" : null;
}

const EQUIPMENT =
  /\b(excavator|mini ex|loader|backhoe|dozer|bulldozer|grader|scraper|skid ?steer|heavy equipment|equipment operator|operating engineer|compact track loader|ctl)\b/i;
const ACTOR_FIT = /\b(excavator|mini ex|wheel ?loader|loader)\b/i;

/** Heavy-equipment seats (excavator, loader, dozer…), not forklifts or warehouse equipment. */
export function isEquipmentOperatorTitle(title: string): boolean {
  return EQUIPMENT.test(title) && !/\b(forklift|fork lift|reach truck|order picker|pallet)\b/i.test(title);
}

/** The posting names a machine Actor works on today (excavator or loader). */
export function namesActorMachine(title: string): boolean {
  return ACTOR_FIT.test(title);
}
