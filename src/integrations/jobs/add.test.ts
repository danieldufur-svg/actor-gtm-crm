import { beforeAll, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { PGlite } from "@electric-sql/pglite";
import * as schema from "@/db/schema";
import type { Db } from "@/db/client";
import { addJobPosting } from "./add";

let db: Db;
beforeAll(async () => {
  const pg = drizzle(new PGlite(), { schema });
  await migrate(pg, { migrationsFolder: "./drizzle" });
  db = pg as unknown as Db;
  await db.insert(schema.accounts).values({ name: "Example Builders, Inc.", stage: "contacted", source: "permit" });
});

it("turns job openings into leads, typed by title, without duplicates", async () => {
  const forklift = await addJobPosting(db, { company: "Example Cold Storage", title: "Forklift Driver - Nights", city: "Hayward", url: "https://www.indeed.com/viewjob?jk=1" });
  expect(forklift).toMatchObject({ status: "added", accountCreated: true, type: "operator" });

  const sup = await addJobPosting(db, { company: "EXAMPLE BUILDERS INC", title: "Construction Superintendent" });
  expect(sup).toMatchObject({ status: "added", accountCreated: false, type: "gc" }); // matched the existing GC

  expect(await addJobPosting(db, { company: "Example Cold Storage", title: "Forklift Driver - Nights" })).toMatchObject({ status: "duplicate" });
  expect(await addJobPosting(db, { company: "Example Co", title: "Receptionist" })).toMatchObject({ status: "skipped" });
  expect(await addJobPosting(db, { company: "Example Co", title: "Receptionist", type: "gc" })).toMatchObject({ status: "added" });

  const accts = await db.select().from(schema.accounts);
  const cold = accts.find((a) => a.name === "Example Cold Storage")!;
  expect(cold).toMatchObject({ source: "job_posting", stage: "sourced", outreachMedium: "job_application" });
  expect(accts.find((a) => a.name.startsWith("Example Builders"))!.stage).toBe("contacted"); // untouched
  const posts = await db.select().from(schema.jobPostings);
  expect(posts.find((p) => p.title.startsWith("Forklift"))!.board).toBe("Indeed");
  expect(posts).toHaveLength(3);
});
