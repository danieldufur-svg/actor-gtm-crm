/**
 * Import your lead spreadsheet:  npm run import:leads -- path/to/leads.csv [--dry-run]
 * Matches existing accounts by name (case-insensitive) so re-running is safe.
 */
import { readFileSync } from "node:fs";
import { sql } from "drizzle-orm";
import { createDb } from "../src/db/client";
import { accounts, activities, contacts } from "../src/db/schema";
import { parseLeadsCsv } from "../src/lib/leads-csv";

const file = process.argv[2];
const dryRun = process.argv.includes("--dry-run");
if (!file) {
  console.error("Usage: npm run import:leads -- path/to/leads.csv [--dry-run]");
  process.exit(1);
}

const { rows, skipped, unmapped } = parseLeadsCsv(readFileSync(file, "utf8"));
console.log(`Parsed ${rows.length} leads; skipped ${skipped.length}.`);
for (const s of skipped) console.log(`  line ${s.line}: ${s.reason}`);
if (unmapped.length) console.log(`Columns not imported: ${unmapped.join(", ")}`);
if (dryRun) {
  console.table(rows.slice(0, 10));
  process.exit(0);
}

const db = await createDb();
let created = 0;
let matched = 0;

for (const r of rows) {
  const existing = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(sql`lower(${accounts.name}) = lower(${r.company})`)
    .limit(1);

  let accountId = existing[0]?.id;
  if (accountId) {
    matched++;
    continue; // already imported: don't duplicate its contact or notes
  } else {
    const [a] = await db
      .insert(accounts)
      .values({ name: r.company, type: r.type, source: r.source, category: r.category, outreachMedium: r.medium, city: r.city, licenseNumber: r.licenseNumber, fleetSize: r.fleetSize })
      .returning({ id: accounts.id });
    accountId = a.id;
    created++;
    await db.insert(activities).values({ accountId, kind: "system", summary: `Imported from ${file}`, integration: "csv" });
  }

  if (r.contactName || r.email || r.phone) {
    await db.insert(contacts).values({
      accountId,
      name: r.contactName ?? "[Unknown contact]",
      role: r.role,
      email: r.email,
      phone: r.phone,
      preferredChannel: r.phone ? "sms" : r.email ? "email" : undefined,
    });
  }
  if (r.notes) await db.insert(activities).values({ accountId, kind: "note", summary: r.notes });
}

console.log(`Done: ${created} new accounts, ${matched} matched existing.`);
process.exit(0);
