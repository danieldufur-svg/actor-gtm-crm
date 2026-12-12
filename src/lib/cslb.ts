/**
 * CSLB "List by Classification and County" (free, from
 * https://www.cslb.ca.gov/onlineservices/dataportal/ListByCounty). Column names vary by
 * export, so headers are matched by alias and anything unrecognised is reported, not guessed.
 */

export type CslbLicense = {
  licenseNumber: string;
  businessName: string;
  address: string | null;
  city: string | null;
  county: string | null;
  zip: string | null;
  phone: string | null;
  status: string | null;
  classifications: string[];
  expiresOn: string | null;
};

const ALIASES: Record<keyof CslbLicense, string[]> = {
  licenseNumber: ["license number", "licenseno", "license no", "license #", "lic number", "lic-number", "licno", "license"],
  businessName: ["business name", "businessname", "bus-name", "name", "business"],
  address: ["address", "mailing address", "street", "address1", "mailingaddress"],
  city: ["city"],
  county: ["county"],
  zip: ["zip", "zipcode", "zip code", "postal code"],
  phone: ["business phone", "businessphone", "phone", "telephone", "phone number"],
  status: ["primary status", "primarystatus", "status", "license status"],
  classifications: ["classifications(s)", "classification(s)", "classifications", "classification", "class", "classes"],
  expiresOn: ["expiration date", "expirationdate", "expire date", "expires"],
};

const norm = (s: string) => s.trim().toLowerCase().replace(/[_\s]+/g, " ");

export function mapCslbHeaders(headers: string[]) {
  const map: Partial<Record<keyof CslbLicense, string>> = {};
  for (const [field, aliases] of Object.entries(ALIASES) as [keyof CslbLicense, string[]][]) {
    const hit = headers.find((h) => aliases.includes(norm(h)));
    if (hit) map[field] = hit;
  }
  return map;
}

/** "A| C12 |C-8" or "A, C-12" → ["A", "C-12", "C-8"] */
export function parseClasses(v: string | null | undefined): string[] {
  if (!v) return [];
  return [
    ...new Set(
      v
        .toUpperCase()
        .split(/[|,;/]|\s+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => s.replace(/^C-?(\d+)$/, "C-$1").replace(/^D-?(\d+)$/, "D-$1")),
    ),
  ];
}

/**
 * Classes whose work is done with excavators and loaders, weighted for lead scoring.
 * A = General Engineering, C-12 = Earthwork & Paving, C-34 = Pipeline,
 * C-42 = Sanitation System, C-32 = Parking & Highway Improvement, C-8 = Concrete,
 * C-57 = Well Drilling, C-27 = Landscaping (compact excavators), B = General Building.
 */
export const HEAVY_CLASS_WEIGHT: Record<string, number> = {
  A: 35,
  "C-12": 35,
  "C-34": 25,
  "C-42": 25,
  "C-32": 20,
  "C-8": 12,
  "C-57": 10,
  "C-27": 10,
  B: 5,
};

export function heavyEquipmentScore(classes: string[]): { score: number; matched: string[] } {
  const matched = classes.filter((c) => c in HEAVY_CLASS_WEIGHT);
  const score = Math.min(100, matched.reduce((s, c) => s + HEAVY_CLASS_WEIGHT[c], 0));
  return { score, matched };
}

export type CslbParse = { licenses: CslbLicense[]; unmapped: string[]; skipped: number };

export function parseCslbRows(rows: Record<string, unknown>[]): CslbParse {
  const headers = rows.length ? Object.keys(rows[0]) : [];
  const map = mapCslbHeaders(headers);
  if (!map.licenseNumber || !map.businessName) {
    throw new Error(
      `Couldn't find license number and business name columns. Headers seen: ${headers.join(", ")}`,
    );
  }
  const used = new Set(Object.values(map));
  const get = (r: Record<string, unknown>, f: keyof CslbLicense) => {
    const col = map[f];
    const v = col === undefined ? undefined : r[col];
    const s = v === undefined || v === null ? "" : String(v).trim();
    return s || null;
  };

  const licenses: CslbLicense[] = [];
  let skipped = 0;
  for (const r of rows) {
    const licenseNumber = get(r, "licenseNumber")?.replace(/\D/g, "");
    const businessName = get(r, "businessName");
    if (!licenseNumber || !businessName) {
      skipped++;
      continue;
    }
    licenses.push({
      licenseNumber,
      businessName,
      address: get(r, "address"),
      city: get(r, "city"),
      county: get(r, "county"),
      zip: get(r, "zip"),
      phone: get(r, "phone"),
      status: get(r, "status"),
      classifications: parseClasses(get(r, "classifications")),
      expiresOn: toDate(r[map.expiresOn ?? ""]),
    });
  }
  return { licenses, unmapped: headers.filter((h) => !used.has(h)), skipped };
}

function toDate(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  const s = v ? String(v).trim() : "";
  const us = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (us) return `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
  const iso = s.match(/^\d{4}-\d{2}-\d{2}/);
  return iso ? iso[0] : null;
}
