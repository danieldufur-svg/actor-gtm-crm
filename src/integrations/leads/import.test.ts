import { beforeAll, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import * as schema from "@/db/schema";
import type { Db } from "@/db/client";
import { parseLeadsCsv } from "@/lib/leads-csv";
import { importLeads } from "./import";

let db: Db;
beforeAll(async () => {
  const pg = drizzle(new PGlite(), { schema });
  await migrate(pg, { migrationsFolder: "./drizzle" });
  db = pg as unknown as Db;
});

it("imports the downloadable template, and re-importing adds nothing", async () => {
  const { rows, skipped, unmapped } = parseLeadsCsv(readFileSync("public/lead-template.csv", "utf8"));
  expect(skipped).toHaveLength(0);
  expect(unmapped).toEqual([]); // every template column is understood
  const first = await importLeads(db, rows, "template");
  expect(first).toMatchObject({ created: 2, matched: 0, contactsAdded: 1 });
  const wh = (await db.select().from(schema.accounts)).find((a) => a.name.startsWith("Example Distribution"))!;
  expect(wh).toMatchObject({ category: "warehouses", outreachMedium: "cold_call", type: "warehouse", companySize: "51–200", fleetSize: 4, temperature: "hot", qualified: true });
  const gr = (await db.select().from(schema.accounts)).find((a) => a.name === "Example Grading Inc")!;
  expect(gr).toMatchObject({ temperature: "warm", qualified: false });
  const person = (await db.select().from(schema.contacts))[0];
  expect(person).toMatchObject({ name: "Jordan Example", phone: "+15105550100" });
  expect(await importLeads(db, rows, "template")).toMatchObject({ created: 0, matched: 2 });
});
