import { createDb, migrateDb } from "../src/db/client";
import { withDbRetry } from "./db-retry.mts";

await withDbRetry(async () => migrateDb(await createDb({ session: true })));
console.log("Migrations applied.");
process.exit(0);
