// Backs up the database to backups/ourfinance-<date>.dump (pg_dump's custom format). Neon's
// free plan keeps only six hours of history, so this is the way back from an older mistake
// (spec 27).
//
//   1. In .env, set BACKUP_DATABASE_URL to the production DIRECT_URL (Neon, not the pooled
//      one), exactly as it is in Vercel. Never paste it anywhere else.
//   2. npm run db:backup
//
// Restoring is in docs/operations.md.

import { once } from "node:events";
import { createWriteStream, mkdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { databaseUrl, runInDocker } from "./pg-docker.mjs";

const url = databaseUrl("BACKUP_DATABASE_URL", "see the top of scripts/backup-db.mjs");

const directory = "backups";
mkdirSync(directory, { recursive: true });
const stamp = new Date().toISOString().slice(0, 19).replace(/[-:]/g, "").replace("T", "-");
const file = join(directory, `ourfinance-${stamp}.dump`);

// "wx": never overwrites an earlier backup; a second run in the same second stops here.
const output = createWriteStream(file, { flags: "wx" });
try {
  await once(output, "open");
} catch (error) {
  console.error(`Couldn't create ${file}: ${error.message}`);
  process.exit(1);
}

const dump = runInDocker(
  'pg_dump --format=custom --no-owner --no-privileges --dbname="$BACKUP_DATABASE_URL"',
  { name: "BACKUP_DATABASE_URL", url, stdout: "pipe" },
);

try {
  // Done only when pg_dump exited and every byte is written to the file.
  const [, [code]] = await Promise.all([pipeline(dump.stdout, output), once(dump, "close")]);
  if (code !== 0) throw new Error(`pg_dump failed (exit code ${code})`);
} catch (error) {
  dump.kill();
  output.destroy();
  // A partial dump would look like a backup; don't keep it.
  rmSync(file, { force: true });
  console.error(`${error.message}; no backup was written.`);
  process.exit(1);
}
console.log(`Backed up to ${file} (${Math.round(statSync(file).size / 1024)} KB).`);
