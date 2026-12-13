import type { NormalizedPermit, PermitAdapter } from "./types";

/**
 * San Francisco DBI on DataSF (Socrata).
 *   Building Permits  https://data.sfgov.org/d/i98e-djp9
 *   Permit Contacts   https://data.sfgov.org/d/3pee-9qhc  (contractor firm + CSLB license)
 * Optional SOCRATA_APP_TOKEN raises rate limits.
 */
const HOST = "https://data.sfgov.org";
const KEYWORDS = ["excavat", "grading", "shoring", "trench", "underground", "retaining wall", "foundation", "demolition", "site work", "new construction"];

export type SfPermitRow = {
  permit_number: string;
  permit_type_definition?: string;
  description?: string;
  estimated_cost?: string;
  revised_cost?: string;
  issued_date?: string;
  street_number?: string;
  street_name?: string;
  street_suffix?: string;
  zipcode?: string;
  location?: { coordinates?: number[] };
};

export type SfContactRow = { permit_number: string; role?: string; firm_name?: string; license1?: string };

/**
 * SF records owner-builder permits with placeholder "contractors", seen in the 2026 data as
 * "Owner Builder" / OWN, "Owner" / OWNER and "Homeowner's Permit" / 000001. Real CSLB
 * licenses are 5 to 8 digits.
 */
export function isOwnerBuilderContact(firm?: string | null, license?: string | null): boolean {
  if (/\bowner\b|owner's|homeowner/i.test(firm ?? "")) return true;
  const lic = (license ?? "").trim();
  return !/^\d{5,8}$/.test(lic) || Number(lic) < 1000;
}

export function normalizeSf(permits: SfPermitRow[], contacts: SfContactRow[]): NormalizedPermit[] {
  const contractorByPermit = new Map<string, SfContactRow>();
  for (const c of contacts) if (c.role === "contractor") contractorByPermit.set(c.permit_number, c);

  return permits.map((p) => {
    const c = contractorByPermit.get(p.permit_number);
    const ownerBuilder = !c || isOwnerBuilderContact(c.firm_name, c.license1);
    const est = num(p.estimated_cost);
    const rev = num(p.revised_cost);
    const coords = p.location?.coordinates;
    return {
      source: "sf",
      permitNumber: p.permit_number,
      city: "San Francisco",
      address: [p.street_number, p.street_name, p.street_suffix].filter(Boolean).join(" "),
      description: p.description ?? "",
      workType: p.permit_type_definition ?? null,
      subtype: null,
      valuation: Math.max(est ?? 0, rev ?? 0) || null,
      issuedOn: p.issued_date?.slice(0, 10) ?? null,
      contractorName: ownerBuilder ? null : c?.firm_name?.trim() || null,
      contractorLicense: ownerBuilder ? null : c?.license1?.trim() || null,
      ownerBuilder,
      lng: coords?.[0] ?? null,
      lat: coords?.[1] ?? null,
      sourceUrl: `https://dbiweb02.sfgov.org/dbipts/default.aspx?page=Permit&PermitNumber=${p.permit_number}`,
    };
  });
}

async function soql<T>(dataset: string, params: Record<string, string>): Promise<T[]> {
  const url = `${HOST}/resource/${dataset}.json?${new URLSearchParams(params)}`;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (process.env.SOCRATA_APP_TOKEN) headers["X-App-Token"] = process.env.SOCRATA_APP_TOKEN;
  const res = await fetch(url, { headers, cache: "no-store" });
  if (!res.ok) throw new Error(`DataSF ${dataset} ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

export const sfAdapter: PermitAdapter = {
  id: "sf",
  label: "San Francisco DBI",
  async fetchRecent({ sinceDays }) {
    const since = new Date(Date.now() - sinceDays * 86400_000).toISOString().slice(0, 10);
    const like = KEYWORDS.map((k) => `lower(description) like '%${k}%'`).join(" OR ");
    const permits = await soql<SfPermitRow>("i98e-djp9", {
      $select: "permit_number,permit_type_definition,description,estimated_cost,revised_cost,issued_date,street_number,street_name,street_suffix,zipcode,location",
      $where: `issued_date >= '${since}' AND (${like})`,
      $order: "issued_date DESC",
      $limit: "1000",
    });
    const contacts: SfContactRow[] = [];
    for (let i = 0; i < permits.length; i += 150) {
      const ids = permits.slice(i, i + 150).map((p) => `'${p.permit_number.replace(/'/g, "")}'`).join(",");
      if (!ids) break;
      contacts.push(
        ...(await soql<SfContactRow>("3pee-9qhc", {
          $select: "permit_number,role,firm_name,license1",
          $where: `role='contractor' AND permit_number in (${ids})`,
          $limit: "1000",
        })),
      );
    }
    return normalizeSf(permits, contacts);
  },
};

function num(v?: string): number | null {
  const n = v ? Number.parseFloat(v) : NaN;
  return Number.isFinite(n) ? n : null;
}
