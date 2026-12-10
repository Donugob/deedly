import { sql } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  __deedlyAppSql?: ReturnType<typeof postgres>;
};

function getAppSql() {
  if (!globalForDb.__deedlyAppSql) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error("DATABASE_URL is not configured.");
    }
    // CRITICAL: prepare: false is required for Supabase Supavisor Transaction Pooler (port 6543).
    // Keep serverless pool size tiny (max: 2) so concurrent Vercel lambdas never exhaust Supabase free-tier slots.
    globalForDb.__deedlyAppSql = postgres(url, {
      prepare: false,
      max: process.env.VERCEL ? 2 : 10,
      idle_timeout: 10,
      max_lifetime: 60 * 5,
      connect_timeout: 15,
    });
  }
  return globalForDb.__deedlyAppSql;
}

export const db = drizzle(getAppSql(), { schema });

export type AppDb = PostgresJsDatabase<typeof schema>;
export type ChamberTx = Parameters<Parameters<AppDb["transaction"]>[0]>[0];

/**
 * Executes a tenant-scoped database operation inside a transaction with
 * PostgreSQL Row-Level Security bound strictly to `chamberId` for the
 * lifetime of that transaction (safe under Supavisor/PgBouncer transaction pooling).
 */
export async function withChamberContext<T>(
  chamberId: string,
  fn: (tx: ChamberTx) => Promise<T>,
): Promise<T> {
  if (!chamberId) {
    throw new Error("chamberId is required for tenant-scoped database access.");
  }
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config('app.current_chamber_id', ${chamberId}, true)`,
    );
    return fn(tx);
  });
}
