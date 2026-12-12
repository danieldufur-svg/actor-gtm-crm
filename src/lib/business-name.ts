/**
 * Helpers for business names from public records. The CRM stores businesses only:
 * individual names (homeowners, permit agents) are dropped at the adapter boundary.
 */

const SUFFIXES = /\b(INCORPORATED|INC|LLC|L L C|LTD|CORPORATION|CORP|CO|COMPANY|LP|L P|LLP|PC)\b/g;

/** Comparison key: "Clune Construction Company L P" and "CLUNE CONSTRUCTION CO." match. */
export function nameKey(name: string): string {
  return name
    .toUpperCase()
    .replace(/&/g, " AND ")
    .replace(/[^A-Z0-9 ]+/g, " ")
    .replace(SUFFIXES, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const BUSINESS_MARKERS =
  /\b(INC|LLC|CORP|CORPORATION|CO|COMPANY|LP|LTD|HOMES|BUILDERS?|BUILDING|CONSTRUCTION|CONST|CONTRACTORS?|DEVELOPMENT|DEVELOPERS?|GROUP|ENTERPRISES?|EXCAVATING|EXCAVATION|GRADING|ENGINEERING|PAVING|PARTNERS|PROPERTIES|INVESTMENTS?|SERVICES|ASSOC|ASSOCIATES)\b/i;

export function looksLikeBusiness(name: string): boolean {
  return BUSINESS_MARKERS.test(name);
}

/**
 * San José fields read "COMPANY NAME  Person Name" (two spaces before the agent).
 * Keep the company part only.
 */
export function companyPart(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const first = raw.split(/\s{2,}/)[0]?.trim();
  if (!first || first.startsWith("[")) return null;
  return first.replace(/[,.]\s*$/, "").trim() || null;
}

const SMALL = new Set(["and", "of", "the", "&"]);
const KEEP_UPPER = new Set(["LLC", "LP", "II", "III", "USA", "CA", "SF"]);

/** "NILSENE BUILDER, INC." → "Nilsene Builder, Inc." (leaves mixed-case names alone). */
export function displayName(name: string): string {
  if (name !== name.toUpperCase()) return name.trim();
  return name
    .toLowerCase()
    .split(/(\s+)/)
    .map((w, i) => {
      const bare = w.replace(/[^a-z]/g, "").toUpperCase();
      if (KEEP_UPPER.has(bare)) return w.toUpperCase();
      if (i > 0 && SMALL.has(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join("")
    .trim();
}
