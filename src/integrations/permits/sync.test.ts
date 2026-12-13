import { beforeAll, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import type { Db } from "@/db/client";
import { syncPermits } from "./sync";

// Full sync against an in-memory Postgres, replaying the recorded real permits.
let db: Db;
beforeAll(async () => {
  const pg = drizzle(new PGlite(), { schema });
  await migrate(pg, { migrationsFolder: "./drizzle" });
  db = pg as unknown as Db;
  // An account that already exists under a slightly different name.
  await db.insert(schema.accounts).values({ name: "Mueller Nicholls, Inc.", stage: "contacted", source: "referral" });
});

it("creates leads from qualifying permits and attaches to existing accounts", async () => {
  const stats = await syncPermits(db, { mode: "mock" });
  expect(stats.fetched).toBe(17);
  expect(stats.failedSources).toBe(0);

  const accts = await db.select().from(schema.accounts);
  const names = accts.map((a) => a.name).sort();
  // Edenbridge's four new homes on one street add up to a lead; each alone is only "watch".
  expect(names).toEqual(
    ["Custom Home Investment Inc", "Edenbridge Homes", "Mueller Nicholls, Inc.", "Nilsene Builder, Inc"].sort(),
  );
  expect(stats.accountsMatched).toBe(1); // Mueller Nicholls matched by name, not duplicated
  const mueller = accts.find((a) => a.name.startsWith("Mueller"))!;
  expect(mueller.stage).toBe("contacted"); // sync never moves an existing deal backwards

  // Interior remodels by big GCs are stored but never become leads.
  const clune = await db.select().from(schema.permits).where(eq(schema.permits.permitNumber, "202606183547"));
  expect(clune[0]).toMatchObject({ tier: "low", accountId: null });

  // Owner-builder grading permit: a strong signal with no contractor to pitch yet.
  const clay = await db.select().from(schema.permits).where(eq(schema.permits.permitNumber, "202611030268"));
  expect(clay[0]).toMatchObject({ tier: "lead", ownerBuilder: true, accountId: null });
});

it("is idempotent", async () => {
  const before = await db.select().from(schema.accounts);
  const acts = (await db.select().from(schema.activities)).length;
  await syncPermits(db, { mode: "mock" });
  expect((await db.select().from(schema.accounts)).length).toBe(before.length);
  expect((await db.select().from(schema.permits)).length).toBe(17);
  expect((await db.select().from(schema.activities)).length).toBe(acts); // no duplicate timeline entries
  const runs = await db.select().from(schema.syncRuns);
  expect(runs.map((r) => r.ok)).toEqual([true, true]);
});

it("CSLB import enriches matched accounts and can create heavy-equipment leads", async () => {
  const { importCslbLicenses } = await import("@/integrations/cslb/import");
  const stats = await importCslbLicenses(
    db,
    [
      // Sample rows (not real licensees) except the license number SF published for Mueller Nicholls.
      { licenseNumber: "588872", businessName: "MUELLER NICHOLLS INC", address: null, city: "OAKLAND", county: "ALAMEDA", zip: null, phone: null, status: "CLEAR", classifications: ["A", "B"], expiresOn: null },
      { licenseNumber: "9000001", businessName: "EXAMPLE GRADING INC", address: null, city: "HAYWARD", county: "ALAMEDA", zip: null, phone: "(510) 555-0100", status: "CLEAR", classifications: ["A", "C-12"], expiresOn: null },
      { licenseNumber: "9000002", businessName: "EXAMPLE PAINTING CO", address: null, city: "OAKLAND", county: "ALAMEDA", zip: null, phone: null, status: "CLEAR", classifications: ["C-33"], expiresOn: null },
    ],
    { asLeads: true },
  );
  expect(stats).toMatchObject({ licenses: 3, heavy: 2, accountsEnriched: 1, leadsCreated: 1 });
  const accts = await db.select().from(schema.accounts);
  expect(accts.find((a) => a.name.startsWith("Mueller"))).toMatchObject({ licenseNumber: "588872", licenseClasses: "A, B" });
  expect(accts.find((a) => a.name === "Example Grading Inc")).toMatchObject({ source: "cslb", city: "Hayward", score: 70 });
  expect(accts.some((a) => a.name.startsWith("Example Painting"))).toBe(false);
});

it("handles a large live-sized feed with duplicate rows in batches", async () => {
  const base = {
    source: "sf" as const, city: "San Francisco", workType: null, subtype: null, issuedOn: "2026-12-01",
    contractorLicense: null, ownerBuilder: false, lat: null, lng: null, sourceUrl: "https://example.org",
  };
  const many = Array.from({ length: 450 }, (_, i) => ({
    ...base,
    permitNumber: `BULK-${i}`,
    address: `${i} Example St`,
    description: i % 3 === 0 ? "mass grading and excavation for new foundation" : "interior remodel, non-structural",
    valuation: i % 3 === 0 ? 1_200_000 : 40_000,
    contractorName: `Example Bulk Grading ${i % 5}`,
  }));
  const withDupes = [...many, ...many.slice(0, 30)]; // SF repeats a permit once per address
  const adapter = { id: "sf" as const, label: "bulk", fetchRecent: async () => withDupes };

  const stats = await syncPermits(db, { adapters: [adapter] });
  expect(stats.fetched).toBe(450);
  expect(stats.upserted).toBe(450);
  const again = await syncPermits(db, { adapters: [adapter] });
  expect(again.upserted).toBe(450);
  const bulk = (await db.select().from(schema.permits)).filter((p) => p.permitNumber.startsWith("BULK-"));
  expect(bulk).toHaveLength(450);
  expect(bulk.filter((p) => p.tier === "lead").length).toBe(150);
  // All 5 builders qualify as leads, so every permit of theirs (low-score ones too) links to their account.
  expect(new Set(bulk.map((p) => p.accountId)).size).toBe(5);
  expect(bulk.every((p) => p.accountId)).toBe(true);
});

it("removes an untouched 'Owner Builder' placeholder account but never one you've worked", async () => {
  const { removeOwnerPlaceholderAccounts } = await import("./sync");
  const [ob] = await db.insert(schema.accounts).values({ name: "Owner Builder", source: "permit", stage: "sourced" }).returning();
  const [worked] = await db.insert(schema.accounts).values({ name: "Owner", source: "permit", stage: "sourced" }).returning();
  await db.insert(schema.contacts).values({ accountId: worked.id, name: "Example Person" });
  await removeOwnerPlaceholderAccounts(db);
  const ids = (await db.select().from(schema.accounts)).map((a) => a.id);
  expect(ids).not.toContain(ob.id);
  expect(ids).toContain(worked.id);
});
