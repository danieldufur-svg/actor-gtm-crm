import { beforeAll, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { PGlite } from "@electric-sql/pglite";
import * as schema from "@/db/schema";
import type { Db } from "@/db/client";
import { normalizePhone, parseVcf } from "@/lib/vcard";
import { applyVcfImport, planVcfImport } from "./import-vcf";

// iPhone-style vCard 3.0 + Android-style 2.1 with quoted-printable; all sample people.
const VCF = [
  "BEGIN:VCARD", "VERSION:3.0", "N:Rivera;Sam;;;", "FN:Sam Rivera", "ORG:Sample Bayside Distribution Warehouse;",
  "TITLE:Facilities Manager", "item1.TEL;type=CELL;type=pref:(510) 555-0142", "EMAIL;type=WORK:sam@example.com", "END:VCARD",
  "BEGIN:VCARD", "VERSION:3.0", "FN:Mom", "TEL;type=CELL:415-555-0199", "END:VCARD",
  "BEGIN:VCARD", "VERSION:2.1", "N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Pe=C3=B1a;Ana;;;",
  "FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Ana Pe=C3=B1a", "ORG:Example Earthmoving\\, Inc.",
  "TEL;CELL:+1 408 555 0177", "END:VCARD",
  "BEGIN:VCARD", "VERSION:3.0", "FN:Lee Park", "ORG:Example Earthmoving Inc", "TEL:4085550188", "NOTE:met at the yard", "END:VCARD",
].join("\r\n");

let db: Db;
beforeAll(async () => {
  const pg = drizzle(new PGlite(), { schema });
  await migrate(pg, { migrationsFolder: "./drizzle" });
  db = pg as unknown as Db;
  await db.insert(schema.accounts).values({ name: "Sample Bayside Distribution Warehouse", category: "warehouses", isSample: true });
});

it("parses iPhone and Android vCards", () => {
  const cards = parseVcf(VCF);
  expect(cards).toHaveLength(4);
  expect(cards[0]).toMatchObject({ name: "Sam Rivera", title: "Facilities Manager", phones: ["+15105550142"], emails: ["sam@example.com"] });
  expect(cards[2]).toMatchObject({ name: "Ana Peña", org: "Example Earthmoving, Inc.", phones: ["+14085550177"] });
  expect(normalizePhone("555-01")).toBeNull();
});

it("imports business contacts only, groups people by company, and is re-run safe", async () => {
  const plan = await planVcfImport(db, parseVcf(VCF));
  expect(plan.map((d) => d.action)).toEqual(["add", "skip", "create", "create"]);
  const stats = await applyVcfImport(db, plan);
  expect(stats).toMatchObject({ skippedPersonal: 1, contactsAdded: 3, accountsCreated: 1 });

  const people = await db.select().from(schema.contacts);
  expect(people.map((p) => p.name).sort()).toEqual(["Ana Peña", "Lee Park", "Sam Rivera"]);
  expect(people.some((p) => p.name === "Mom" || p.phone === "+14155550199")).toBe(false);

  const again = await planVcfImport(db, parseVcf(VCF));
  expect(again.filter((d) => d.action !== "skip")).toHaveLength(0);
});
