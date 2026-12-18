/** Runs during deploy: loads sample data only into an empty database, never over real data. */
import { sql } from "drizzle-orm";
import { createDb } from "../src/db/client";
import { withDbRetry } from "./db-retry.mts";
import { accounts } from "../src/db/schema";

const [{ n }] = await withDbRetry(async () => (await createDb({ session: true })).select({ n: sql<number>`count(*)::int` }).from(accounts));
if (n > 0 || process.env.SKIP_SAMPLE_DATA === "1") {
  console.log(`Database has ${n} accounts; leaving it alone.`);
  process.exit(0);
}
await import("./seed.mts");
