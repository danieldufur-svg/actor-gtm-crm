import { createDb, migrateDb } from "../src/db/client";

const db = await createDb({ session: true });
await migrateDb(db);
console.log("Migrations applied.");
process.exit(0);
