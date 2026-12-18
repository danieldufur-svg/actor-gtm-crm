/**
 * Outreach vocabulary for the pipeline. Add a category or medium here and it appears in
 * filters, cards and the CSV importer; no migration needed (stored as text, validated here).
 */

export const PROSPECT_CATEGORIES = [
  { id: "warehouses", label: "Warehouses" },
  { id: "petroleum", label: "Petroleum" },
  { id: "data_centers", label: "Data centers" },
] as const;

export const CONTACT_MEDIUMS = [
  { id: "cold_email", label: "Cold email" },
  { id: "cold_call", label: "Cold call" },
  { id: "gift_basket", label: "Gift basket" },
  { id: "job_application", label: "Via job posting" },
  { id: "walk_in", label: "Walk-in" },
] as const;

export type ProspectCategory = (typeof PROSPECT_CATEGORIES)[number]["id"];
export type ContactMedium = (typeof CONTACT_MEDIUMS)[number]["id"];

const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

/** "Warehouse", "warehouses", "WAREHOUSING" → "warehouses"; unknown → null. */
export function toCategory(v?: string | null): ProspectCategory | null {
  if (!v) return null;
  const s = slug(v);
  const hit = PROSPECT_CATEGORIES.find((c) => c.id === s || s.startsWith(c.id.replace(/s$/, "")));
  return hit?.id ?? null;
}

/** "Cold Email", "email", "call", "phone", "gift basket", "basket" → medium id; unknown → null. */
export function toMedium(v?: string | null): ContactMedium | null {
  if (!v) return null;
  const s = slug(v);
  if (s.includes("gift") || s.includes("basket")) return "gift_basket";
  if (s.includes("walk") || s.includes("in_person") || s.includes("visit")) return "walk_in";
  if (s.includes("job") || s.includes("application") || s.includes("posting")) return "job_application";
  if (s.includes("call") || s.includes("phone")) return "cold_call";
  if (s.includes("email") || s.includes("e_mail") || s === "mail") return "cold_email";
  return null;
}

export const categoryLabel = (id?: string | null) => PROSPECT_CATEGORIES.find((c) => c.id === id)?.label ?? null;
export const mediumLabel = (id?: string | null) => CONTACT_MEDIUMS.find((m) => m.id === id)?.label ?? null;

/** How hot a lead is, your call. Ordered hottest first. */
export const TEMPERATURES = [
  { id: "hot", label: "Hot" },
  { id: "warm", label: "Warm" },
  { id: "cold", label: "Cold" },
] as const;
export type Temperature = (typeof TEMPERATURES)[number]["id"];
export const isTemperature = (v: unknown): v is Temperature => TEMPERATURES.some((t) => t.id === v);
export const temperatureLabel = (id?: string | null) => TEMPERATURES.find((t) => t.id === id)?.label ?? null;

/** "Hot", "HOT lead", "h" → "hot"; anything else → null. */
export function toTemperature(v?: string | null): Temperature | null {
  const s = (v ?? "").trim().toLowerCase();
  if (!s) return null;
  if (s.startsWith("h")) return "hot";
  if (s.startsWith("w")) return "warm";
  if (s.startsWith("c")) return "cold";
  return null;
}

/** "Yes", "y", "x", "true", "qualified", "1" → true; "No", "not qualified", "" → false. */
export function toQualified(v?: string | null): boolean {
  const s = (v ?? "").trim().toLowerCase();
  if (!s || s.startsWith("n") || s.includes("not") || s === "0" || s === "false") return false;
  return ["y", "yes", "x", "✓", "true", "1", "qualified"].some((t) => s === t || s.startsWith(t));
}

/** What kind of company it is. Order = how they appear in menus. */
export const COMPANY_TYPES = [
  { id: "general_contractor", label: "General contractor", short: "GC" },
  { id: "subcontractor", label: "Subcontractor", short: "Sub" },
  { id: "warehouse", label: "Warehouse", short: "Warehouse" },
  { id: "dealer", label: "Equipment dealer", short: "Dealer" },
  { id: "fleet_owner", label: "Fleet owner", short: "Fleet owner" },
  { id: "fleet_renter", label: "Fleet renter", short: "Fleet renter" },
  { id: "contractor", label: "Contractor (other)", short: "Contractor" },
] as const;
export type CompanyType = (typeof COMPANY_TYPES)[number]["id"];
export const isCompanyType = (v: unknown): v is CompanyType => COMPANY_TYPES.some((t) => t.id === v);
export const companyTypeLabel = (id?: string | null) => COMPANY_TYPES.find((t) => t.id === id)?.label ?? null;
export const companyTypeShort = (id?: string | null) => COMPANY_TYPES.find((t) => t.id === id)?.short ?? null;

/** Employee bands. */
export const COMPANY_SIZES = ["1–10", "11–50", "51–200", "201–500", "500+"] as const;
export type CompanySize = (typeof COMPANY_SIZES)[number];
export const isCompanySize = (v: unknown): v is CompanySize => (COMPANY_SIZES as readonly string[]).includes(v as string);

/** "GC", "general contractor", "sub", "Subcontractor", "warehouse", "3PL", "dealer"... → type. */
export function toCompanyType(v?: string | null): CompanyType {
  const s = (v ?? "").trim().toLowerCase();
  if (!s) return "contractor";
  if (s === "gc" || s.includes("general contractor") || s.includes("general")) return "general_contractor";
  if (s === "sub" || s.startsWith("sub") || s.includes("subcontract")) return "subcontractor";
  if (s.includes("warehouse") || s.includes("distribution") || s.includes("3pl") || s.includes("logistics") || s.includes("cold storage")) return "warehouse";
  if (s.includes("dealer")) return "dealer";
  if (s.includes("rent")) return "fleet_renter";
  if (s.includes("fleet")) return "fleet_owner";
  return "contractor";
}

/** "35", "11-50", "about 120 employees", "500+" → band; unknown → null. */
export function toCompanySize(v?: string | number | null): CompanySize | null {
  if (v === null || v === undefined || v === "") return null;
  const str = String(v).replace(/[–—]/g, "-").replace(/,/g, "");
  const nums = [...str.matchAll(/\d+/g)].map((m) => Number(m[0]));
  if (!nums.length) return null;
  const n = nums.length >= 2 ? Math.round((nums[0] + nums[1]) / 2) : nums[0];
  if (/\+/.test(str) && n >= 500) return "500+";
  if (n <= 10) return "1–10";
  if (n <= 50) return "11–50";
  if (n <= 200) return "51–200";
  if (n <= 500) return "201–500";
  return "500+";
}

/**
 * Fit: your call on how good a target the company is for Actor, separate from temperature
 * (how interested they are). A cold lead can still be a good fit.
 */
export const FITS = [
  { id: "good", label: "Good fit" },
  { id: "fine", label: "Fine" },
  { id: "poor", label: "Poor fit" },
] as const;
export type Fit = (typeof FITS)[number]["id"];
export const isFit = (v: unknown): v is Fit => FITS.some((f) => f.id === v);
export const fitLabel = (id?: string | null) => FITS.find((f) => f.id === id)?.label ?? null;
export function toFit(v?: string | null): Fit | null {
  const s = (v ?? "").trim().toLowerCase();
  if (!s) return null;
  if (/poor|bad|no fit|not a fit|low/.test(s)) return "poor";
  if (/good|great|strong|high|top|a\b/.test(s)) return "good";
  if (/fine|ok|okay|medium|mid|average|maybe/.test(s)) return "fine";
  return null;
}
