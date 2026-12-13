/**
 * Import your lead spreadsheet:  npm run import:leads -- path/to/leads.csv [--dry-run]
 * (On the hosted app, use the Import page instead.)
 */
import { readFileSync } from "node:fs";
import { createDb } from "../src/db/client";
import { importLeads } from "../src/integrations/leads/import";
import { parseLeadsCsv } from "../src/lib/leads-csv";

const file = process.argv[2];
if (!file) {
  console.error("Usage: npm run import:leads -- path/to/leads.csv [--dry-run]");
  process.exit(1);
}
const { rows, skipped, unmapped } = parseLeadsCsv(readFileSync(file, "utf8"));
console.log(`Parsed ${rows.length} leads; skipped ${skipped.length}.`);
for (const s of skipped) console.log(`  line ${s.line}: ${s.reason}`);
if (unmapped.length) console.log(`Columns not imported: ${unmapped.join(", ")}`);
if (process.argv.includes("--dry-run")) {
  console.table(rows.slice(0, 10));
  process.exit(0);
}
const stats = await importLeads(await createDb(), rows, file);
console.log(`Done: ${stats.created} new companies, ${stats.matched} already in the CRM, ${stats.contactsAdded} contacts.`);
process.exit(0);
