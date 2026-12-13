/** Runs during deploy: adds sample warehouses and rental customers once, and dates sample outreach. Samples only. */
import { createDb } from "../src/db/client";
import { addSampleOperatorJobs, addSampleRentals, addSampleWarehouses, backfillSampleOutreach } from "../src/integrations/samples/warehouses";

if (process.env.SKIP_SAMPLE_DATA === "1") process.exit(0);
const db = await createDb();
const w = await addSampleWarehouses(db);
const r = await addSampleRentals(db);
const j = await addSampleOperatorJobs(db);
const o = await backfillSampleOutreach(db);
console.log(`Samples: +${w} warehouses, +${r} rental customers, +${j} operator job openings, ${o} contact dates filled in.`);
process.exit(0);
