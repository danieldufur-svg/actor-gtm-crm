import "server-only";
import { createDb } from "./client";

// One client per server process.
const globalForDb = globalThis as unknown as { __db?: Awaited<ReturnType<typeof createDb>> };

export async function getDb() {
  if (!globalForDb.__db) globalForDb.__db = await createDb();
  return globalForDb.__db;
}

export * as schema from "./schema";
