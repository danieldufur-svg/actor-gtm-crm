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

it("logs the visit or call from the sheet, with its outcome, next step and notes", async () => {
  const { parseLeadsCsv } = await import("@/lib/leads-csv");
  const csv = [
    "Company,City,How reached,Contact,Role,Outcome,Temperature,Next step,Notes,Date",
    "Example Utah Recycling,\"Ogden, UT\",Walk-in,Front desk,Receptionist,Said they'd call if interested,Warm,Follow-up call in a week,About 4 excavators,2026-12-15",
    "Example Utah Dealer,Salt Lake City,Cold call,Josh,Owner,Open to a sales call,Hot,Book the sales call,,",
    "Example Utah Mine,Salt Lake City,Cold call,,,,Cold,Submit the vendor form,,",
  ].join("\n");
  const { rows } = parseLeadsCsv(csv);
  expect(rows.map((r) => [r.touch, r.outcome])).toEqual([["walk_up", "callback"], ["call", "connected"], ["call", undefined]]);
  await importLeads(db, rows, "utah.csv");
  const accts = await db.select().from(schema.accounts);
  const rec = accts.find((a) => a.name === "Example Utah Recycling")!;
  expect(rec).toMatchObject({ stage: "contacted", temperature: "warm", nextStep: "Follow-up call in a week", city: "Ogden, UT" });
  expect(accts.find((a) => a.name === "Example Utah Mine")!.stage).toBe("sourced");
  const acts = await db.select().from(schema.activities);
  const visit = acts.find((x) => x.accountId === rec.id && x.kind === "walk_up")!;
  expect(visit.outcome).toBe("callback");
  expect(visit.contactId).not.toBeNull();
  expect(visit.occurredAt.toISOString().slice(0, 10)).toBe("2026-12-15");
  expect(acts.some((x) => x.accountId === rec.id && x.integration === "comment" && x.summary === "About 4 excavators")).toBe(true);
});

it("adds every person and touch when a company has several rows", async () => {
  const { parseLeadsCsv } = await import("@/lib/leads-csv");
  const csv = [
    "Company,Contact,How reached,Outcome,Next step",
    "Example Two Person Co,Pat Example,Walk-in,Met in person,",
    "Example Two Person Co,Sam Example,Cold call,Left voicemail,Call Sam back",
  ].join("\n");
  const res = await importLeads(db, parseLeadsCsv(csv).rows, "two.csv");
  expect(res.created).toBe(1);
  const [a] = (await db.select().from(schema.accounts)).filter((x) => x.name === "Example Two Person Co");
  expect(a).toMatchObject({ stage: "contacted", nextStep: "Call Sam back" });
  const people = (await db.select().from(schema.contacts)).filter((c) => c.accountId === a.id);
  expect(people.map((p) => p.name).sort()).toEqual(["Pat Example", "Sam Example"]);
  const touches = (await db.select().from(schema.activities)).filter((x) => x.accountId === a.id && (x.kind === "walk_up" || x.kind === "call"));
  expect(touches.map((x) => x.outcome).sort()).toEqual(["connected", "voicemail"]);
});
