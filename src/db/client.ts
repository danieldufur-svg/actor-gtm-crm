import * as schema from "./schema";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/**
 * DATABASE_URL set → Postgres (Supabase in production).
 * Unset → embedded PGlite in .data/pglite, so the app runs with zero setup.
 */
export async function createDb(opts: { session?: boolean } = {}): Promise<Db> {
  const raw = process.env.DATABASE_URL;
  if (raw) {
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const postgres = (await import("postgres")).default;
    const url = opts.session ? raw : runtimeUrl(raw);
    // prepare:false works with Supabase's poolers. One short-lived connection per serverless
    // instance, released when idle, so many instances don't exhaust the pooler's client limit.
    return drizzle(postgres(url, { prepare: false, max: opts.session ? 1 : 2, idle_timeout: 5, max_lifetime: 60 * 5, connect_timeout: 15 }), { schema }) as unknown as Db;
  }
  if (process.env.VERCEL) {
    // Vercel's filesystem is read-only, so the local PGlite fallback can't work there.
    throw new Error(
      "DATABASE_URL is not set. Add your Supabase Session pooler connection string in Vercel → Settings → Environment Variables (Production), then redeploy.",
    );
  }
  const { drizzle } = await import("drizzle-orm/pglite");
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.PGLITE_DIR ?? ".data/pglite";
  const { mkdirSync } = await import("node:fs");
  mkdirSync(dir, { recursive: true });
  return drizzle(new PGlite(dir), { schema }) as unknown as Db;
}

/**
 * Supabase's Session pooler (port 5432) allows only a few clients at once, which serverless
 * functions run out of ("max clients reached"). The app's queries go through the Transaction
 * pooler on 6543 of the same host instead; migrations keep the session URL.
 * Only when DATABASE_POOL_MODE=transaction is set.
 */
export function runtimeUrl(url: string): string {
  // Off unless asked for: switching ports made live queries hang (Dec 18). Opt in with DATABASE_POOL_MODE=transaction.
  if (process.env.DATABASE_POOL_MODE !== "transaction") return url;
  try {
    const u = new URL(url);
    if (u.hostname.endsWith(".pooler.supabase.com") && (u.port === "5432" || u.port === "")) {
      u.port = "6543";
      return u.toString();
    }
  } catch {}
  return url;
}

/** Apply the SQL migrations in ./drizzle with the matching driver's migrator. */
export async function migrateDb(db: Db) {
  const migrationsFolder = "./drizzle";
  if (process.env.DATABASE_URL) {
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await migrate(db as any, { migrationsFolder });
  } else {
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await migrate(db as any, { migrationsFolder });
  }
}
