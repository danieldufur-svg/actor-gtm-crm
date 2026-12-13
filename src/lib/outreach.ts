/**
 * Outreach vocabulary for the pipeline. Add a category or medium here and it appears in
 * filters, cards and the CSV importer; no migration needed (stored as text, validated here).
 */

export const PROSPECT_CATEGORIES = [{ id: "warehouses", label: "Warehouses" }] as const;

export const CONTACT_MEDIUMS = [
  { id: "cold_email", label: "Cold email" },
  { id: "cold_call", label: "Cold call" },
  { id: "gift_basket", label: "Gift basket" },
  { id: "job_application", label: "Via job posting" },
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
  if (s.includes("job") || s.includes("application") || s.includes("posting")) return "job_application";
  if (s.includes("call") || s.includes("phone")) return "cold_call";
  if (s.includes("email") || s.includes("e_mail") || s === "mail") return "cold_email";
  return null;
}

export const categoryLabel = (id?: string | null) => PROSPECT_CATEGORIES.find((c) => c.id === id)?.label ?? null;
export const mediumLabel = (id?: string | null) => CONTACT_MEDIUMS.find((m) => m.id === id)?.label ?? null;
