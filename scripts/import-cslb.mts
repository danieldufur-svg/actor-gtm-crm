/**
 * Import a CSLB "List by Classification and County" file.
 *
 *   1. Go to https://www.cslb.ca.gov/onlineservices/dataportal/ListByCounty
 *   2. Pick classes (A, C-12, C-34, C-42 ...) and Bay Area counties, download the list
 *   3. npm run import:cslb -- path/to/list.xlsx [--as-leads] [--dry-run]
 *
 * Accepts .csv and .xlsx. If CSLB gives you an old-style .xls, open it and "Save as" CSV first.
 */
import { readFileSync } from "node:fs";
import Papa from "papaparse";
import ExcelJS from "exceljs";
import { createDb } from "../src/db/client";
import { heavyEquipmentScore, parseCslbRows } from "../src/lib/cslb";
import { importCslbLicenses } from "../src/integrations/cslb/import";

const file = process.argv[2];
const asLeads = process.argv.includes("--as-leads");
const dryRun = process.argv.includes("--dry-run");
if (!file) {
  console.error("Usage: npm run import:cslb -- path/to/list.(csv|xlsx) [--as-leads] [--dry-run]");
  process.exit(1);
}

async function readRows(path: string): Promise<Record<string, unknown>[]> {
  if (/\.csv$/i.test(path) || /\.txt$/i.test(path)) {
    return Papa.parse<Record<string, string>>(readFileSync(path, "utf8"), { header: true, skipEmptyLines: true }).data;
  }
  if (/\.xlsx$/i.test(path)) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(path);
    const ws = wb.worksheets[0];
    const headers: string[] = [];
    ws.getRow(1).eachCell((c, i) => (headers[i] = String(c.text).trim()));
    const rows: Record<string, unknown>[] = [];
    ws.eachRow((row, n) => {
      if (n === 1) return;
      const r: Record<string, unknown> = {};
      row.eachCell((c, i) => headers[i] && (r[headers[i]] = c.value instanceof Date ? c.value : c.text));
      rows.push(r);
    });
    return rows;
  }
  throw new Error("Unsupported file type. Use .csv or .xlsx (open an .xls in Excel/Sheets and save as CSV).");
}

const { licenses, unmapped, skipped } = parseCslbRows(await readRows(file));
const heavy = licenses.filter((l) => heavyEquipmentScore(l.classifications).score >= 35);
console.log(`Parsed ${licenses.length} licenses (${heavy.length} heavy-equipment classes); skipped ${skipped}.`);
if (unmapped.length) console.log(`Columns not used: ${unmapped.join(", ")}`);
if (dryRun) {
  console.table(heavy.slice(0, 10).map((l) => ({ license: l.licenseNumber, name: l.businessName, city: l.city, classes: l.classifications.join(" ") })));
  process.exit(0);
}

const db = await createDb();
const stats = await importCslbLicenses(db, licenses, { asLeads });
console.log(`Stored ${stats.licenses} licenses; linked ${stats.accountsEnriched} accounts; created ${stats.leadsCreated} leads.`);
process.exit(0);
