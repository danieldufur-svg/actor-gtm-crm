import Papa from "papaparse";
import { accountType, leadSource } from "@/db/schema";
import { fallbackCompany } from "./inbound";
import { toCallOutcome, toOutreachKind, type CallOutcome, type OutreachKind } from "./calls";
import { toCompanySize, toCompanyType, toFit, type CompanySize, type Fit } from "./outreach";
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
  fit?: Fit;
  qualified?: boolean;
  companySize?: CompanySize;
  city?: string;
  licenseNumber?: string;
  fleetSize?: number;
  contactName?: string;
  role?: string;
  email?: string;
  phone?: string;
  notes?: string;
  /** The visit or call you made: logged on the timeline with its outcome. */
  touch?: OutreachKind;
  outcome?: CallOutcome;
  touchedOn?: string;
  nextStep?: string;
};

/** Header aliases, so whatever spreadsheet you've been keeping imports as-is. */
const ALIASES: Record<keyof LeadRow, string[]> = {
  company: ["company", "company name", "company_name", "account", "business", "business name", "organization", "organisation", "name", "contractor"],
  type: ["type", "company type", "account type", "segment", "gc/sub"],
  source: ["source", "lead source"],
  category: ["prospect category", "category", "industry", "vertical", "prospect type"],
  medium: ["medium", "medium of contact", "contact medium", "outreach", "outreach medium", "channel"],
  temperature: ["temperature", "temp", "hot/warm/cold", "heat", "lead temperature"],
  fit: ["fit", "target fit", "tag", "fit tag", "priority"],
  qualified: ["qualified", "qualified?", "is qualified", "qualification"],
  companySize: ["company size", "size", "employees", "# employees", "number of employees", "headcount", "company_size"],
  city: ["city", "location", "town", "area", "city_name"],
  licenseNumber: ["license", "license number", "license #", "cslb", "cslb #", "lic"],
  fleetSize: ["fleet size", "fleet", "machines", "# machines", "equipment count"],
  contactName: ["contact", "contact name", "person", "principal", "owner", "full name", "full_name", "your name"],
  role: ["role", "title", "position", "job title", "job_title"],
  email: ["email", "e-mail", "email address", "email_address", "work email", "work_email"],
  phone: ["phone", "phone number", "phone_number", "mobile", "cell", "work phone number", "work_phone_number"],
  notes: ["notes", "note", "comments", "comment", "message", "how can we help?", "what can we help with?", "details"],
  touch: ["how reached", "how", "reached via", "touch", "contact method", "outreach type", "visit or call"],
  outcome: ["outcome", "result", "how it went", "call outcome", "status"],
  touchedOn: ["date", "contacted on", "visited on", "called on", "date contacted", "last contacted"],
  nextStep: ["next step", "next steps", "next", "follow up", "follow-up", "next action"],
};

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

export function mapHeaders(headers: string[]): Partial<Record<keyof LeadRow, string>> {
  const out: Partial<Record<keyof LeadRow, string>> = {};
  // Aliases are listed best match first, so "Company" beats a generic "Name" wherever it sits.
  for (const [field, aliases] of Object.entries(ALIASES) as [keyof LeadRow, string[]][]) {
    for (const alias of aliases) {
      const hit = headers.find((h) => norm(h) === alias);
      if (hit) {
        out[field] = hit;
        break;
      }
    }
  }
  return out;
}


function toSource(v?: string): LeadSource {
  const s = norm(v ?? "").replace(/[\s-]+/g, "_");
  if ((leadSource.enumValues as readonly string[]).includes(s)) return s as LeadSource;
  if (s.includes("permit")) return "permit";
  if (s.includes("instagram") || s === "ig" || s.startsWith("ig_") || s.includes("meta") || s.includes("facebook")) return "instagram_ad";
  if (s.includes("website") || s.includes("demo") || s.includes("web_form") || s.includes("inbound")) return "website_demo";
  if (s.includes("walk")) return "walk_up";
  if (s.includes("refer")) return "referral";
  if (s.includes("dealer")) return "dealer_network";
  if (s.includes("google") || s.includes("maps")) return "places";
  return "manual_import";
}

export type ParseResult = { rows: LeadRow[]; skipped: { line: number; reason: string }[]; unmapped: string[] };

/**
 * opts.inbound: rows from an inbound form (website demo, Instagram lead ad). A missing company
 * falls back to the email's domain or the person's name; first/last name columns are joined.
 */
export function parseLeadsCsv(csv: string, opts: { inbound?: boolean } = {}): ParseResult {
  const parsed = Papa.parse<Record<string, string>>(csv, { header: true, skipEmptyLines: true });
  const headers = parsed.meta.fields ?? [];
  const map = mapHeaders(headers);
  // On inbound forms a bare "Name" column is the person who wrote in, not a company.
  if (opts.inbound) {
    const nameCol = headers.find((h) => norm(h) === "name");
    if (nameCol && map.company === nameCol) delete map.company;
    if (nameCol && !map.contactName && map.company !== nameCol) map.contactName = nameCol;
  }
  const used = new Set(Object.values(map));
  const rows: LeadRow[] = [];
  const skipped: ParseResult["skipped"] = [];

  parsed.data.forEach((raw, i) => {
    const get = (f: keyof LeadRow) => {
      const col = map[f];
      const v = col ? raw[col]?.trim() : undefined;
      return v ? v : undefined;
    };
    const rawByName = (...names: string[]) => {
      const col = headers.find((h) => names.includes(norm(h)));
      return col ? raw[col]?.trim() || undefined : undefined;
    };
    let contactName = get("contactName");
    if (!contactName && opts.inbound) {
      contactName = [rawByName("first_name", "first name"), rawByName("last_name", "last name")].filter(Boolean).join(" ") || undefined;
    }
    const company = get("company") ?? (opts.inbound ? fallbackCompany(contactName, get("email")) ?? undefined : undefined);
    if (!company) {
      skipped.push({ line: i + 2, reason: "no company name" });
      return;
    }
    const fleet = get("fleetSize");
    const fleetSize = fleet ? Number.parseInt(fleet.replace(/[^\d]/g, ""), 10) : undefined;
    rows.push({
      company,
      type: toCompanyType(get("type")),
      source: toSource(get("source")),
      category: toCategory(get("category")) ?? undefined,
      medium: toMedium(get("medium")) ?? undefined,
      temperature: toTemperature(get("temperature")) ?? undefined,
      fit: toFit(get("fit")) ?? undefined,
      qualified: get("qualified") === undefined ? undefined : toQualified(get("qualified")),
      companySize: toCompanySize(get("companySize")) ?? undefined,
      city: get("city"),
      licenseNumber: get("licenseNumber"),
      fleetSize: Number.isFinite(fleetSize) ? fleetSize : undefined,
      contactName,
      role: get("role"),
      email: get("email"),
      phone: get("phone"),
      notes: get("notes"),
      touch: toOutreachKind(get("touch")) ?? undefined,
      outcome: toCallOutcome(get("outcome")) ?? undefined,
      touchedOn: get("touchedOn"),
      nextStep: get("nextStep"),
    });
  });

  const joined = opts.inbound ? new Set(["first_name", "first name", "last_name", "last name"]) : new Set<string>();
  return { rows, skipped, unmapped: headers.filter((h) => !used.has(h) && !joined.has(norm(h))) };
}
