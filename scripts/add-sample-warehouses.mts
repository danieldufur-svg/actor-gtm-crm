/** Runs during deploy: adds sample warehouses and rental customers once, and dates sample outreach. Samples only. */
import { createDb } from "../src/db/client";
import { withDbRetry } from "./db-retry.mts";
import { addSampleOperatorJobs, addSampleRentals, addSampleWarehouses, backfillSampleOutreach } from "../src/integrations/samples/warehouses";

if (process.env.SKIP_SAMPLE_DATA === "1") process.exit(0);
const { w, r, j, o } = await withDbRetry(async () => {
  const db = await createDb({ session: true });
  return { w: await addSampleWarehouses(db), r: await addSampleRentals(db), j: await addSampleOperatorJobs(db), o: await backfillSampleOutreach(db) };
});
console.log(`Samples: +${w} warehouses, +${r} rental customers, +${j} operator job openings, ${o} contact dates filled in.`);
process.exit(0);
