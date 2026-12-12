/**
 * Import business contacts from a phone export.
 *
 *   iPhone:  Contacts app → Lists → long-press "All Contacts" → Export → .vcf
 *            (or iCloud.com → Contacts → select → Export vCard)
 *   Android: Contacts app → Fix & manage → Export to file → .vcf
 *
 *   npm run import:vcf -- contacts.vcf [--dry-run] [--no-create]
 *
 * Only business contacts are imported (they have a company, or match a CRM contact's
 * phone/email). Personal contacts are skipped and never stored. --no-create attaches
 * contacts to existing accounts only.
 */
import { readFileSync } from "node:fs";
import { createDb } from "../src/db/client";
import { parseVcf } from "../src/lib/vcard";
import { applyVcfImport, planVcfImport } from "../src/integrations/phone/import-vcf";

const file = process.argv[2];
if (!file) {
  console.error("Usage: npm run import:vcf -- contacts.vcf [--dry-run] [--no-create]");
  process.exit(1);
}
const dryRun = process.argv.includes("--dry-run");
const createAccounts = !process.argv.includes("--no-create");

const cards = parseVcf(readFileSync(file, "utf8"));
const db = await createDb();
const plan = await planVcfImport(db, cards, { createAccounts });

const count = (a: string) => plan.filter((d) => d.action === a).length;
console.log(`${cards.length} contacts in file: ${count("add")} attach to existing accounts, ${count("create")} need a new account, ${count("skip")} skipped (personal or already in CRM).`);
if (dryRun) {
  console.table(
    plan
      .filter((d) => d.action !== "skip")
      .slice(0, 25)
      .map((d) => ({ action: d.action, name: d.contact.name, company: d.action === "add" ? d.accountName : d.action === "create" ? d.company : "", phone: d.contact.phones[0] ?? "" })),
  );
  process.exit(0);
}
console.log(await applyVcfImport(db, plan));
process.exit(0);
