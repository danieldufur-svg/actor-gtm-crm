import { beforeAll, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { PGlite } from "@electric-sql/pglite";
import * as schema from "@/db/schema";
import type { Db } from "@/db/client";
import { removeSampleCompanies } from "./remove";

let db: Db;
beforeAll(async () => {
  const pg = drizzle(new PGlite(), { schema });
  await migrate(pg, { migrationsFolder: "./drizzle" });
  db = pg as unknown as Db;
});

it("removes only sample companies in the chosen pipeline, with their people", async () => {
  const [s] = await db.insert(schema.accounts).values({ name: "Sample Demo Co", isSample: true }).returning();
  await db.insert(schema.contacts).values({ accountId: s.id, name: "Sample Person" });
  await db.insert(schema.accounts).values([
    { name: "Real Utah Lead", isSample: false },
    { name: "Sample Rental Co", isSample: true, pipeline: "rental" },
  ]);
  expect(await removeSampleCompanies(db, "demo")).toEqual(["Sample Demo Co"]);
  const left = (await db.select().from(schema.accounts)).map((a) => a.name).sort();
  expect(left).toEqual(["Real Utah Lead", "Sample Rental Co"]);
  expect(await db.select().from(schema.contacts)).toHaveLength(0);
});
