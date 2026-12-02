import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/**
 * Creates a direct PostgreSQL client (used ONLY for migrations, bootstrap
 * scripts, seeding, and isolated integration tests).
 */
export function createDirectClient(connectionString: string) {
  const client = postgres(connectionString, {
    prepare: false,
    max: 5,
    connect_timeout: 15,
  });
  const directDb = drizzle(client, { schema });
  return { client, db: directDb };
}
