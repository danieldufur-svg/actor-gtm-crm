export type PermitSourceId = "sf" | "san_jose";

/** One permit, normalised across cities. Business fields only: no homeowner or agent names. */
export type NormalizedPermit = {
  source: PermitSourceId;
  permitNumber: string;
  city: string;
  address: string;
  description: string;
  workType: string | null;
  subtype: string | null;
  valuation: number | null;
  issuedOn: string | null; // YYYY-MM-DD
  contractorName: string | null;
  contractorLicense: string | null;
  ownerBuilder: boolean;
  lat: number | null;
  lng: number | null;
  sourceUrl: string;
};

export interface PermitAdapter {
  id: PermitSourceId;
  label: string;
  fetchRecent(opts: { sinceDays: number }): Promise<NormalizedPermit[]>;
}
