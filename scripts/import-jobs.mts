/**
 * Bulk-add job openings from a spreadsheet you kept while searching.
 *   npm run import:jobs -- openings.csv [--dry-run]
 * Columns (any order, loose names): Company, Job title, Type (optional), City, Link, Posted, Notes.
 */
import { readFileSync } from "node:fs";
import Papa from "papaparse";
import { createDb } from "../src/db/client";
import { addJobPosting } from "../src/integrations/jobs/add";
import { classifyJobTitle, isBayArea } from "../src/lib/job-postings";

const file = process.argv[2];
if (!file) {
  console.error("Usage: npm run import:jobs -- openings.csv [--dry-run]");
  process.exit(1);
}
const rows = Papa.parse<Record<string, string>>(readFileSync(file, "utf8"), { header: true, skipEmptyLines: true }).data;
const pick = (r: Record<string, string>, ...names: string[]) => {
  const key = Object.keys(r).find((k) => names.includes(k.trim().toLowerCase()));
  return key ? r[key]?.trim() : "";
};
const items = rows.map((r) => ({
  company: pick(r, "company", "company name", "employer"),
  title: pick(r, "job title", "title", "position", "role"),
  type: pick(r, "type", "opening type").toLowerCase().includes("gc") ? "gc" : pick(r, "type", "opening type").toLowerCase().includes("operator") ? "operator" : "",
  city: pick(r, "city", "location"),
  url: pick(r, "link", "url", "posting"),
  postedOn: pick(r, "posted", "posted on", "date") || null,
  notes: pick(r, "notes", "note"),
}));

if (process.argv.includes("--dry-run")) {
  console.table(items.map((i) => ({ company: i.company, title: i.title, type: i.type || classifyJobTitle(i.title) || "?", city: i.city, bayArea: isBayArea(i.city) })));
  process.exit(0);
}
const db = await createDb();
const tally: Record<string, number> = {};
for (const i of items) {
  const res = await addJobPosting(db, i);
  tally[res.status] = (tally[res.status] ?? 0) + 1;
  if (res.status === "skipped") console.log(`  skipped ${i.company} / ${i.title}: ${res.reason}`);
}
console.log(tally);
process.exit(0);
