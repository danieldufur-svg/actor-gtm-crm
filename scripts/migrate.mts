import { createDb, migrateDb } from "../src/db/client";

const db = await createDb();
await migrateDb(db);
console.log("Migrations applied.");
process.exit(0);
