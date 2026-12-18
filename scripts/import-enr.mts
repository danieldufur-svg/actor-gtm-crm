/** npm run import:enr -- list.csv [--year 2026]: load ENR Top 400 petroleum + data center firms onto the Demos pipeline. */
import { readFileSync } from "node:fs";
import { createDb } from "../src/db/client";
import { parseEnrCsv } from "../src/lib/enr";
import { importEnrFirms } from "../src/integrations/enr/import";

const file = process.argv[2];
if (!file) { console.error("Usage: npm run import:enr -- list.csv [--year 2026]"); process.exit(1); }
const yi = process.argv.indexOf("--year");
const year = yi > 0 ? Number(process.argv[yi + 1]) : 2026;
const { rows, skipped } = parseEnrCsv(readFileSync(file, "utf8"));
const stats = await importEnrFirms(await createDb(), rows, year);
console.log({ ...stats, skipped });
process.exit(0);
