import { companyPart, displayName, looksLikeBusiness } from "@/lib/business-name";
import type { NormalizedPermit, PermitAdapter } from "./types";

/**
 * San José "Last 30 days Building Permits" on the city's CKAN portal (reloaded daily).
 *   https://data.sanjoseca.gov/dataset/last-30-days-building-permits
 * Grading permits are issued by Public Works and are not in this feed, so the signal here
 * is New Construction (ground-up work needs excavation for foundations and utilities).
 * Owner names are never read. The applicant is used only when the contractor field is empty
 * and the applicant is clearly a business (e.g. a home builder); individuals are dropped.
 */
const HOST = "https://data.sanjoseca.gov";
const RESOURCE_ID = "045b3678-e923-4002-b696-300955bc6d06";

export type SanJoseRow = {
  gx_location?: string | null;
  CONTRACTOR?: string | null;
  FOLDERNUMBER: string;
  FOLDERDESC?: string | null;
  FOLDERNAME?: string | null;
  SUBTYPEDESCRIPTION?: string | null;
  WORKDESCRIPTION?: string | null;
  ISSUEDATE?: string | null;
  PERMITVALUATION?: string | null;
  APPLICANT?: string | null; // read only through looksLikeBusiness()
  // OWNERNAME exists in the feed but is deliberately not read.
};

export function normalizeSanJose(rows: SanJoseRow[]): NormalizedPermit[] {
  return rows.map((r) => {
    const applicant = companyPart(r.APPLICANT);
    const contractor =
      companyPart(r.CONTRACTOR) ?? (applicant && looksLikeBusiness(applicant) ? applicant : null);
    return {
      source: "san_jose",
      permitNumber: r.FOLDERNUMBER,
      city: "San Jose",
      address: displayName((r.gx_location ?? "").split(",")[0].replace(/\s+/g, " ").trim()),
      description: sentenceCase((r.FOLDERNAME ?? "").replace(/\(BEPM ?\d+%\)/gi, "").replace(/\s+/g, " ").trim()),
      workType: r.WORKDESCRIPTION ?? null,
      subtype: [r.FOLDERDESC, r.SUBTYPEDESCRIPTION].filter(Boolean).join(" / ").replace(/\s+/g, " ") || null,
      valuation: r.PERMITVALUATION ? Number.parseFloat(r.PERMITVALUATION) || null : null,
      issuedOn: toIsoDate(r.ISSUEDATE),
      contractorName: contractor,
      contractorLicense: null, // not published in this feed; matched later by name
      ownerBuilder: !contractor,
      lat: null,
      lng: null,
      sourceUrl: `https://data.sanjoseca.gov/dataset/last-30-days-building-permits`,
    };
  });
}

/** "NEW 2-STORY SFR ON VACANT LOT" → "New 2-story SFR on vacant lot" */
export function sentenceCase(s: string): string {
  if (s !== s.toUpperCase()) return s;
  const keep = new Set(["SFR", "ADU", "JADU", "PV", "MEP", "LLC"]);
  const out = s.toLowerCase().replace(/\b[a-z]+\b/g, (w) => (keep.has(w.toUpperCase()) ? w.toUpperCase() : w));
  return out.charAt(0).toUpperCase() + out.slice(1);
}

/** "11/19/2026 12:00:00 AM" → "2026-11-19" */
export function toIsoDate(v?: string | null): string | null {
  const m = v?.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}` : null;
}

export const sanJoseAdapter: PermitAdapter = {
  id: "san_jose",
  label: "San José PBCE",
  async fetchRecent() {
    // The feed only holds the last 30 days, so sinceDays is implicit.
    const params = new URLSearchParams({
      resource_id: RESOURCE_ID,
      filters: JSON.stringify({ WORKDESCRIPTION: "New Construction" }),
      limit: "1000",
    });
    const res = await fetch(`${HOST}/api/3/action/datastore_search?${params}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`San José open data ${res.status}`);
    const body = (await res.json()) as { success: boolean; result: { records: SanJoseRow[] } };
    if (!body.success) throw new Error("San José open data returned success=false");
    return normalizeSanJose(body.result.records);
  },
};
