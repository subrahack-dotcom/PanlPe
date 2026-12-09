// Applies db/migrations/*.sql to the database in DATABASE_URL, in file-name order, each one exactly once.
// Usage: DATABASE_URL=postgresql://... node scripts/migrate.mjs   (Railway runs it before every deploy)
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL is not set."); process.exit(1); }
const dir = fileURLToPath(new URL("../migrations/", import.meta.url));
const sql = postgres(url, { ssl: /sslmode=disable/.test(url) ? false : "verify-full", max: 1, prepare: false, onnotice: () => {} });
try {
  await sql.begin(async (tx) => {
    // One migrator at a time, even when two deploys start together.
    await tx`select pg_advisory_xact_lock(727170001)`;
    await tx`create table if not exists panelpay_migrations (name text primary key, applied_at timestamptz not null default now())`;
    const done = new Set((await tx`select name from panelpay_migrations`).map((r) => r.name));
    const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
    for (const file of files) {
      if (done.has(file)) { console.log(`= ${file} (already applied)`); continue; }
      await tx.unsafe(await readFile(dir + file, "utf8"));
      await tx`insert into panelpay_migrations (name) values (${file})`;
      console.log(`+ ${file}`);
    }
  });
  console.log("Database is up to date.");
} catch (error) {
  console.error("Migration failed, nothing was changed:", error.message);
  process.exitCode = 1;
} finally { await sql.end({ timeout: 5 }); }
