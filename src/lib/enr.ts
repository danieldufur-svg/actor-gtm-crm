/**
 * ENR Top 400 Contractors list: read a spreadsheet of it and keep the firms that do
 * petroleum or telecom work. ENR reports each firm's revenue split by market; the table
 * combines Industrial + Petroleum in one column, and Telecom covers transmission lines and
 * cabling, towers and antennae, and data centers.
 */
import Papa from "papaparse";

export type EnrRow = {
  rank: number;
  name: string;
  location: string | null;
  revenueMil: number | null;
  newContractsMil: number | null;
  industrialPetroleumPct: number;
  telecomPct: number;
  markets: Record<string, number>;
};

/** A firm counts when at least this share of its revenue is in the market. */
export const ENR_MIN_SHARE = 25;

export const ENR_SECTORS = [
  { id: "petroleum", label: "Industrial / petroleum" },
  { id: "telecom", label: "Telecom / data centers" },
] as const;
export type EnrSector = (typeof ENR_SECTORS)[number]["id"];
export const isEnrSector = (v: unknown): v is EnrSector => ENR_SECTORS.some((s) => s.id === v);

export function enrSectors(r: Pick<EnrRow, "industrialPetroleumPct" | "telecomPct">, min = ENR_MIN_SHARE): EnrSector[] {
  const out: EnrSector[] = [];
  if (r.industrialPetroleumPct >= min) out.push("petroleum");
  if (r.telecomPct >= min) out.push("telecom");
  return out;
}

/**
 * The label a firm gets in the CRM: telecom work → "Data centers", industrial/petroleum → "Petroleum".
 * A firm with both gets the bigger share (ties go to data centers).
 */
export function enrCategory(r: Pick<EnrRow, "industrialPetroleumPct" | "telecomPct">, min = ENR_MIN_SHARE): "petroleum" | "data_centers" | null {
  const s = enrSectors(r, min);
  if (s.length === 0) return null;
  if (s.length === 2) return r.telecomPct >= r.industrialPetroleumPct ? "data_centers" : "petroleum";
  return s[0] === "telecom" ? "data_centers" : "petroleum";
}

const MARKET_KEYS: Record<string, string> = {
  gen_bldg: "General building",
  manufacturing: "Manufacturing",
  power: "Power",
  water_sewer: "Water / sewer / waste",
  industrial_petroleum: "Industrial / petroleum",
  transportation: "Transportation",
  haz_waste: "Hazardous waste",
  telecom: "Telecom",
};
export const marketLabel = (k: string) => MARKET_KEYS[k] ?? k;

const key = (h: string) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
const num = (v: unknown): number | null => {
  const s = String(v ?? "").replace(/[$,%\s]/g, "");
  if (!s || /^na$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

/** Header aliases → canonical keys. Loose so an Excel copy with renamed columns still works. */
function canonical(h: string): string | null {
  const k = key(h);
  if (/^(rank|2026_rank|this_year)$/.test(k)) return "rank";
  if (/^(firm|company|name|contractor)$/.test(k)) return "name";
  if (/^(location|hq|headquarters|city)$/.test(k)) return "location";
  if (/revenue/.test(k) && !/intl|international|new/.test(k)) return "revenue";
  if (/new_contracts|^new$/.test(k)) return "new_contracts";
  if (/indus|petrol/.test(k)) return "industrial_petroleum";
  if (/tele/.test(k)) return "telecom";
  if (/gen|building/.test(k)) return "gen_bldg";
  if (/manuf/.test(k)) return "manufacturing";
  if (/power/.test(k)) return "power";
  if (/water|sewer/.test(k)) return "water_sewer";
  if (/transp/.test(k)) return "transportation";
  if (/haz/.test(k)) return "haz_waste";
  return null;
}

/** "TURNER CONSTRUCTION CO., New York City, N.Y." → name + location. */
export function splitFirm(firm: string): { name: string; location: string | null } {
  const clean = firm.replace(/[†*]/g, "").trim();
  const i = clean.indexOf(", ");
  // Keep "Inc."/"LLC" style suffixes with the name.
  const parts = clean.split(", ");
  let n = 1;
  while (n < parts.length && /^(inc|llc|l\.?p|ltd|co|corp)\.?$/i.test(parts[n])) n++;
  if (i < 0) return { name: clean, location: null };
  return { name: parts.slice(0, n).join(", "), location: parts.slice(n).join(", ") || null };
}

export function parseEnrCsv(csv: string): { rows: EnrRow[]; skipped: number } {
  const parsed = Papa.parse<Record<string, string>>(csv.replace(/^\uFEFF/, ""), { header: true, skipEmptyLines: true });
  const fields = parsed.meta.fields ?? [];
  const map = new Map<string, string>();
  for (const f of fields) {
    const c = canonical(f);
    if (c && !map.has(c)) map.set(c, f);
  }
  const get = (r: Record<string, string>, c: string) => (map.has(c) ? r[map.get(c)!] : undefined);
  const rows: EnrRow[] = [];
  let skipped = 0;
  for (const r of parsed.data) {
    const rank = num(get(r, "rank"));
    const rawName = String(get(r, "name") ?? "").trim();
    if (!rank || !rawName) { skipped++; continue; }
    const split = splitFirm(rawName);
    const name = split.name;
    let location = split.location;
    const loc = String(get(r, "location") ?? "").trim();
    if (loc) location = loc;
    const markets: Record<string, number> = {};
    for (const k of Object.keys(MARKET_KEYS)) {
      const v = num(get(r, k));
      if (v !== null) markets[k] = v;
    }
    rows.push({
      rank,
      name,
      location,
      revenueMil: num(get(r, "revenue")),
      newContractsMil: num(get(r, "new_contracts")),
      industrialPetroleumPct: Math.max(0, markets.industrial_petroleum ?? 0),
      telecomPct: Math.max(0, markets.telecom ?? 0),
      markets,
    });
  }
  return { rows, skipped };
}

const PLAIN = new Set(["AND", "OF", "THE", "CO", "CO.", "INC", "INC.", "BY", "FOR", "ONE", "ALL", "BAY", "NEW", "OAK", "SUN", "ACE", "TAS"]);

/**
 * "DPR CONSTRUCTION" → "DPR Construction", "MCDERMOTT INTERNATIONAL" → "McDermott International",
 * "THE WHITING-TURNER CONTRACTING CO." → "The Whiting-Turner Contracting Co.". Short all-caps words are
 * usually initials (DPR, JE, PCL), so they stay capitals. Mixed-case names are left alone.
 */
export function enrDisplayName(name: string): string {
  if (name !== name.toUpperCase()) return name.trim();
  return name
    .trim()
    .split(/\s+/)
    .map((w, i) => {
      const bare = w.replace(/[^A-Z0-9.&]/g, "");
      if (/^[A-Z&]{1,3}$/.test(bare) && !PLAIN.has(bare)) return w;
      if (/^[A-Z]\.([A-Z]\.)+$/.test(bare)) return w; // W.T.
      const lower = w.toLowerCase();
      if (i > 0 && ["and", "of", "the"].includes(lower)) return lower;
      return lower
        .replace(/(^|[-/(’'])([a-z])/g, (_m, p: string, c: string) => p + c.toUpperCase())
        .replace(/^Mc([a-z])/, (_m, c: string) => "Mc" + c.toUpperCase());
    })
    .join(" ");
}

/** $14,299.2 million → "$14.3B"; $772 million → "$772M". */
export function formatRevenue(mil: number | null): string {
  if (mil === null) return "—";
  return mil >= 1000 ? `$${(mil / 1000).toFixed(1)}B` : `$${Math.round(mil)}M`;
}
