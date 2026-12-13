import { beforeAll, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { PGlite } from "@electric-sql/pglite";
import * as schema from "@/db/schema";
import type { Db } from "@/db/client";
import { mockJobsFeed } from "./mock";
import { syncJobsFeed } from "./sync";

let db: Db;
beforeAll(async () => {
  const pg = drizzle(new PGlite(), { schema });
  await migrate(pg, { migrationsFolder: "./drizzle" });
  db = pg as unknown as Db;
  await db.insert(schema.accounts).values({ name: "Sample Tri-Valley Trenching", type: "subcontractor", isSample: true, pipeline: "rental" });
});

it("logs Bay Area equipment-operator postings, skips forklift and out-of-area ones, and never adds twice", async () => {
  const s = await syncJobsFeed(db, mockJobsFeed, new Date("2026-12-13T12:00:00Z"));
  expect(s).toMatchObject({ fetched: 8, added: 6, newCompanies: 5, skippedNotBayArea: 1, skippedNotEquipment: 1 });
  const again = await syncJobsFeed(db, mockJobsFeed, new Date("2026-12-13T12:00:00Z"));
  expect(again).toMatchObject({ added: 0, duplicates: 6 });
  const accts = await db.select().from(schema.accounts);
  expect(accts.filter((a) => a.source === "job_posting").every((a) => a.isSample && a.type === "subcontractor" && a.stage === "sourced")).toBe(true);
  expect(accts.some((a) => a.name.includes("Sacramento"))).toBe(false);
  const runs = await db.select().from(schema.syncRuns);
  expect(runs.every((r) => r.integration === "jobs_feed" && r.mode === "mock" && r.ok)).toBe(true);
});
