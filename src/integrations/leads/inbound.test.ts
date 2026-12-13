import { beforeAll, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { PGlite } from "@electric-sql/pglite";
import * as schema from "@/db/schema";
import type { Db } from "@/db/client";
import { fallbackCompany } from "@/lib/inbound";
import { parseLeadsCsv } from "@/lib/leads-csv";
import { importLeads } from "./import";

let db: Db;
beforeAll(async () => {
  const pg = drizzle(new PGlite(), { schema });
  await migrate(pg, { migrationsFolder: "./drizzle" });
  db = pg as unknown as Db;
});

// Shaped like a Meta Leads Center export (tab-separated; Meta also uses UTF-16). Sample people.
const META = [
  "id\tcreated_time\tad_name\tform_name\tfull_name\temail\tphone_number\tcompany_name\tjob_title\tcity",
  "l:1\t2026-12-12T18:02:11-08:00\tExcavator autonomy\tFleet demo\tAlex Sample\talex@examplegrading.com\t+15105550123\t\tOwner\tHayward",
  "l:2\t2026-12-12T19:40:00-08:00\tExcavator autonomy\tFleet demo\tJamie Sample\tjamie.sample@gmail.com\t(408) 555-0150\t\t\tSan Jose",
  "l:3\t2026-12-13T08:15:00-08:00\tExcavator autonomy\tFleet demo\tTaylor Sample\ttaylor@examplebuilders.co\t\tExample Builders LLC\tPM\tOakland",
].join("\n");

// Shaped like a website "Get a demo" form export.
const WEBSITE = [
  "Name,Email,Company,Phone,Message",
  "Morgan Sample,morgan@examplecivil.com,Example Civil Inc,510-555-0190,We run 12 excavators and want a demo",
  "Riley Sample,riley.sample@gmail.com,,,Interested", // personal email, no company: named after the person
].join("\n");

it("names inbound leads sensibly when the form had no company field", () => {
  expect(fallbackCompany("Alex Sample", "alex@examplegrading.com")).toBe("Examplegrading");
  expect(fallbackCompany("Jamie Sample", "jamie.sample@gmail.com")).toBe("Jamie Sample");
  expect(fallbackCompany(null, null)).toBeNull();
});

it("reads a Meta Leads Center export, including Meta's column names", () => {
  const { rows, skipped, unmapped } = parseLeadsCsv(META, { inbound: true });
  expect(skipped).toEqual([]);
  expect(rows.map((r) => r.company)).toEqual(["Examplegrading", "Jamie Sample", "Example Builders LLC"]);
  expect(rows[0]).toMatchObject({ contactName: "Alex Sample", phone: "+15105550123", role: "Owner", city: "Hayward" });
  expect(unmapped).toEqual(["id", "created_time", "ad_name", "form_name"]);
});

it("a website form's 'Name' column is the person, not the company", () => {
  const { rows } = parseLeadsCsv(WEBSITE, { inbound: true });
  expect(rows[0]).toMatchObject({ company: "Example Civil Inc", contactName: "Morgan Sample", notes: "We run 12 excavators and want a demo" });
  expect(rows[1]).toMatchObject({ company: "Riley Sample", contactName: "Riley Sample" });
  // Outside inbound mode, "Name" still means the company (existing lead sheets rely on it).
  expect(parseLeadsCsv("Name,City\nExample Co,Oakland\n").rows[0].company).toBe("Example Co");
});

it("imports each channel with its source, temperature and next step", async () => {
  const web = await importLeads(db, parseLeadsCsv(WEBSITE, { inbound: true }).rows, "demo-requests.csv", { channel: "website_demo" });
  const ig = await importLeads(db, parseLeadsCsv(META, { inbound: true }).rows, "meta-leads.csv", { channel: "instagram_ad" });
  expect(web.created).toBe(2);
  expect(ig.created).toBe(3);
  const accts = await db.select().from(schema.accounts);
  expect(accts.find((a) => a.name === "Example Civil Inc")).toMatchObject({ source: "website_demo", temperature: "hot", stage: "sourced", nextStep: expect.stringMatching(/24 hours/) });
  expect(accts.find((a) => a.name === "Examplegrading")).toMatchObject({ source: "instagram_ad", temperature: "warm" });
  const runs = (await db.select().from(schema.syncRuns)).map((r) => r.integration);
  expect(runs).toEqual(expect.arrayContaining(["website_demo", "instagram_ad"]));
});
