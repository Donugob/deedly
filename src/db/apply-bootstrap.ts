import "dotenv/config";
import fs from "fs";
import path from "path";
import postgres from "postgres";

async function main() {
  const url = process.env.DATABASE_DIRECT_URL || process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_DIRECT_URL or DATABASE_URL is required.");
  }

  const sqlFilePath = path.join(
    process.cwd(),
    "src/db/sql/fiduciary_bootstrap.sql",
  );
  const bootstrapSql = fs.readFileSync(sqlFilePath, "utf-8");

  const sql = postgres(url, { prepare: false, max: 1 });
  try {
    await sql.unsafe(bootstrapSql);
    console.log("Fiduciary views, append-only triggers, and RLS policies applied.");
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error("Bootstrap failed:", err);
  process.exit(1);
});
