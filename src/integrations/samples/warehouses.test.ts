import { beforeAll, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { PGlite } from "@electric-sql/pglite";
import * as schema from "@/db/schema";
import type { Db } from "@/db/client";
import { addSampleWarehouses, SAMPLE_WAREHOUSES } from "./warehouses";

let db: Db;
beforeAll(async () => {
  const pg = drizzle(new PGlite(), { schema });
  await migrate(pg, { migrationsFolder: "./drizzle" });
  db = pg as unknown as Db;
  await db.insert(schema.accounts).values({ name: "Sample Bayside Distribution Warehouse", type: "fleet_owner", isSample: true });
});

it("adds the sample warehouses once, each with a contact and a forklift job opening", async () => {
  expect(await addSampleWarehouses(db)).toBe(SAMPLE_WAREHOUSES.length);
  expect(await addSampleWarehouses(db)).toBe(0); // marker: never twice
  const accts = await db.select().from(schema.accounts);
  const wh = accts.filter((a) => a.type === "warehouse");
  expect(wh).toHaveLength(SAMPLE_WAREHOUSES.length + 1); // + the old Bayside sample, now typed as a warehouse
  expect(wh.every((a) => a.isSample && a.name.startsWith("Sample"))).toBe(true);
  const jobs = await db.select().from(schema.jobPostings);
  expect(jobs.filter((j) => j.type === "operator")).toHaveLength(SAMPLE_WAREHOUSES.length);
  const people = await db.select().from(schema.contacts);
  expect(people.every((p) => /^\+1415555014\d$/.test(p.phone ?? ""))).toBe(true);
});
