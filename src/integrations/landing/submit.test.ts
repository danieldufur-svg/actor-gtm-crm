import { beforeAll, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { PGlite } from "@electric-sql/pglite";
import * as schema from "@/db/schema";
import type { Db } from "@/db/client";
import { submitLandingLead } from "./submit";

let db: Db;
beforeAll(async () => {
  const pg = drizzle(new PGlite(), { schema });
  await migrate(pg, { migrationsFolder: "./drizzle" });
  db = pg as unknown as Db;
});

const utm = { source: "enr", campaign: "dec-newsletter", content: "excavator-video", medium: "display" };

it("turns an ENR landing-page demo request into a Hot lead with its campaign", async () => {
  const r = await submitLandingLead(db, { name: "Casey Sample", company: "Example Earthworks Inc", email: "Casey@ExampleEarthworks.com", phone: "510 555 0101", fleetSize: 14, message: "Interested for our CAT 308s", utm });
  expect(r).toMatchObject({ ok: true, created: true });
  const [a] = await db.select().from(schema.accounts);
  expect(a).toMatchObject({ name: "Example Earthworks Inc", source: "enr_ad", temperature: "hot", stage: "sourced", fleetSize: 14 });
  const people = await db.select().from(schema.contacts);
  expect(people[0]).toMatchObject({ name: "Casey Sample", email: "casey@exampleearthworks.com", phone: "+15105550101" });
  const acts = await db.select().from(schema.activities);
  expect(acts.map((x) => x.summary).join(" | ")).toMatch(/campaign dec-newsletter · ad excavator-video/);
  expect(acts.find((x) => x.kind === "note")?.summary).toMatch(/Casey Sample wrote: Interested/);
});

it("a second form from the same company attaches to it without duplicating the person", async () => {
  const again = await submitLandingLead(db, { name: "Casey Sample", company: "EXAMPLE EARTHWORKS", email: "casey@exampleearthworks.com", utm });
  expect(again).toMatchObject({ ok: true, created: false });
  expect(await db.select().from(schema.accounts)).toHaveLength(1);
  expect(await db.select().from(schema.contacts)).toHaveLength(1);
});

it("asks for a way to reach them, and names company-less leads sensibly", async () => {
  expect(await submitLandingLead(db, { name: "Pat Sample", utm })).toMatchObject({ ok: false });
  expect(await submitLandingLead(db, { name: "", email: "x@example.com", utm })).toMatchObject({ ok: false });
  expect(await submitLandingLead(db, { name: "Pat Sample", email: "not-an-email", utm })).toMatchObject({ ok: false });
  const r = await submitLandingLead(db, { name: "Pat Sample", email: "pat@examplepaving.com", utm });
  expect(r.ok).toBe(true);
  expect((await db.select().from(schema.accounts)).map((a) => a.name)).toContain("Examplepaving");
});
