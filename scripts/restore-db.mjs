// Restores a backup from npm run db:backup into a new, empty database, then prints how many
// rows each table has, to check it. The full procedure, and switching production to the
// restored database, is in docs/operations.md.
//
//   1. In .env, set RESTORE_DATABASE_URL to the new database's direct connection string
//      (for Neon, not the pooled one). Never paste it anywhere else.
//   2. npm run db:restore -- backups/ourfinance-<date>.dump
//   3. Remove RESTORE_DATABASE_URL from .env again.
//
// Refuses a database that already has tables, so it can't be run over the one the app
// uses. Runs in one transaction: on any error the database is left as it was.

import { once } from "node:events";
import { existsSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { databaseUrl, runInDocker } from "./pg-docker.mjs";

const file = process.argv[2];
if (!file || !existsSync(file)) {
  console.error("Usage: npm run db:restore -- backups/ourfinance-<date>.dump");
  process.exit(1);
}
const name = basename(file);
// The name goes into a shell command in the container.
if (!/^[\w.-]+$/.test(name)) {
  console.error(`Rename the file to letters, digits, ".", "-" and "_" only: ${name}`);
  process.exit(1);
}

const url = databaseUrl("RESTORE_DATABASE_URL", "see the top of scripts/restore-db.mjs");
const db = '"$RESTORE_DATABASE_URL"';
const tables = "from pg_tables where schemaname = 'public'";
const ATTVER = String.raw`^ALTER TABLE ONLY [^;]+ ALTER COLUMN [^;]+ SET \(pg_attver=[0-9]+\);$`;

const restore = runInDocker(
  [
    `n=$(psql ${db} -qAt -c "select count(*) ${tables}") || exit 1`,
    `if [ "$n" != 0 ]; then echo "That database has $n tables: restore only into a new, empty one. Nothing was changed." >&2; exit 1; fi`,
    // The whole backup as SQL first: a cut-off file fails here, before anything is restored.
    `pg_restore --no-owner --no-privileges --file=/tmp/backup.sql /backup/${name} || { echo "The backup can't be read; nothing was restored." >&2; exit 1; }`,
    // Neon (Postgres 16.16) marks columns with its own pg_attver option, which pg_dump
    // writes out and a plain Postgres refuses. Only those whole statements are dropped;
    // a new table gets its own anyway.
    `grep -c -E "${ATTVER}" /tmp/backup.sql | xargs -I{} echo "Left out {} pg_attver column settings."`,
    `grep -v -E "${ATTVER}" /tmp/backup.sql > /tmp/restore.sql || { echo "The backup couldn't be prepared; nothing was restored." >&2; exit 1; }`,
    `psql ${db} -X -q -v ON_ERROR_STOP=1 --single-transaction -f /tmp/restore.sql > /dev/null || { echo "Nothing was restored: the database is as it was." >&2; exit 1; }`,
    `echo "Restored."`,
    // The restore is already committed: a failure from here on is only in counting.
    `counted() { echo "The rows couldn't be counted: check them by hand (docs/operations.md, Restore, step 3)." >&2; exit 1; }`,
    `q=$(psql ${db} -qAt -c "select string_agg(format('select %L, count(*) from %I', tablename, tablename), ' union all ' order by tablename) ${tables}") && [ -n "$q" ] || counted`,
    `echo "Rows per table:"`,
    `psql ${db} -qAt -F ' ' -c "$q" || counted`,
  ].join("\n"),
  {
    name: "RESTORE_DATABASE_URL",
    url,
    mount: { from: resolve(dirname(file)), to: "/backup" },
  },
);
const [code] = await once(restore, "close");
process.exit(code ?? 1);
