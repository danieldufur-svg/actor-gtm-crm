import Papa from "papaparse";
import { accountType, leadSource } from "@/db/schema";
import { toCategory, toMedium, toQualified, toTemperature, type ContactMedium, type ProspectCategory, type Temperature } from "./outreach";

type AccountType = (typeof accountType.enumValues)[number];
type LeadSource = (typeof leadSource.enumValues)[number];

export type LeadRow = {
  company: string;
  type: AccountType;
  source: LeadSource;
  category?: ProspectCategory;
  medium?: ContactMedium;
  temperature?: Temperature;
  qualified?: boolean;
  city?: string;
  licenseNumber?: string;
  fleetSize?: number;
  contactName?: string;
  role?: string;
  email?: string;
  phone?: string;
  notes?: string;
};

/** Header aliases, so whatever spreadsheet you've been keeping imports as-is. */
const ALIASES: Record<keyof LeadRow, string[]> = {
  company: ["company", "company name", "account", "business", "name", "contractor"],
  type: ["type", "account type", "segment"],
  source: ["source", "lead source"],
  category: ["prospect category", "category", "industry", "vertical", "prospect type"],
  medium: ["medium", "medium of contact", "contact medium", "outreach", "outreach medium", "channel"],
  temperature: ["temperature", "temp", "hot/warm/cold", "heat", "lead temperature"],
  qualified: ["qualified", "qualified?", "is qualified", "qualification"],
  city: ["city", "location", "town", "area"],
  licenseNumber: ["license", "license number", "license #", "cslb", "cslb #", "lic"],
  fleetSize: ["fleet size", "fleet", "machines", "# machines", "equipment count"],
  contactName: ["contact", "contact name", "person", "principal", "owner"],
  role: ["role", "title", "position"],
  email: ["email", "e-mail", "email address"],
  phone: ["phone", "phone number", "mobile", "cell"],
  notes: ["notes", "note", "comments"],
};

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

export function mapHeaders(headers: string[]): Partial<Record<keyof LeadRow, string>> {
  const out: Partial<Record<keyof LeadRow, string>> = {};
  for (const [field, aliases] of Object.entries(ALIASES) as [keyof LeadRow, string[]][]) {
    const hit = headers.find((h) => aliases.includes(norm(h)));
    if (hit) out[field] = hit;
  }
  return out;
}

function toType(v?: string): AccountType {
  const s = norm(v ?? "");
  if (s.includes("dealer")) return "dealer";
  if (s.includes("rent")) return "fleet_renter";
  if (s.includes("fleet")) return "fleet_owner";
  return "contractor";
}

function toSource(v?: string): LeadSource {
  const s = norm(v ?? "").replace(/[\s-]+/g, "_");
  if ((leadSource.enumValues as readonly string[]).includes(s)) return s as LeadSource;
  if (s.includes("permit")) return "permit";
  if (s.includes("walk")) return "walk_up";
  if (s.includes("refer")) return "referral";
  if (s.includes("dealer")) return "dealer_network";
  if (s.includes("google") || s.includes("maps")) return "places";
  return "manual_import";
}

export type ParseResult = { rows: LeadRow[]; skipped: { line: number; reason: string }[]; unmapped: string[] };

export function parseLeadsCsv(csv: string): ParseResult {
  const parsed = Papa.parse<Record<string, string>>(csv, { header: true, skipEmptyLines: true });
  const headers = parsed.meta.fields ?? [];
  const map = mapHeaders(headers);
  const used = new Set(Object.values(map));
  const rows: LeadRow[] = [];
  const skipped: ParseResult["skipped"] = [];

  parsed.data.forEach((raw, i) => {
    const get = (f: keyof LeadRow) => {
      const col = map[f];
      const v = col ? raw[col]?.trim() : undefined;
      return v ? v : undefined;
    };
    const company = get("company");
    if (!company) {
      skipped.push({ line: i + 2, reason: "no company name" });
      return;
    }
    const fleet = get("fleetSize");
    const fleetSize = fleet ? Number.parseInt(fleet.replace(/[^\d]/g, ""), 10) : undefined;
    rows.push({
      company,
      type: toType(get("type")),
      source: toSource(get("source")),
      category: toCategory(get("category")) ?? undefined,
      medium: toMedium(get("medium")) ?? undefined,
      temperature: toTemperature(get("temperature")) ?? undefined,
      qualified: get("qualified") === undefined ? undefined : toQualified(get("qualified")),
      city: get("city"),
      licenseNumber: get("licenseNumber"),
      fleetSize: Number.isFinite(fleetSize) ? fleetSize : undefined,
      contactName: get("contactName"),
      role: get("role"),
      email: get("email"),
      phone: get("phone"),
      notes: get("notes"),
    });
  });

  return { rows, skipped, unmapped: headers.filter((h) => !used.has(h)) };
}
