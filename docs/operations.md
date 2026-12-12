# Operations: backups, restore and monitoring

How to back up the production database, restore it, and notice problems (spec 27). The
free plans' limits are in [`free-tier-limits.md`](free-tier-limits.md); the deployment is in
the README.

Everything here runs on your own computer, with Docker Desktop running. The database tools
(`pg_dump`, `pg_restore`, `psql`) run in the `postgres:16` image, so nothing else has to be
installed.

## Is a restore needed at all?

Usually not. Nothing in the app is physically deleted:

- A deleted transaction stays in the database (`deletedAt`), and a shared one also keeps
  its whole history (`transaction_audit_event`: every change, with the values before).
- A category or payment method is turned off, never deleted.

So a single mistake rarely needs a restore. A wrong edit of a shared transaction shows in
its history in the app, with the values before. A deleted transaction, and its history,
is no longer shown in the app, but is still in the database: find it in Neon's SQL Editor
on the `production` branch and add it again in the app.

```sql
SELECT "transactionDate", "amountAgorot", description, "deletedAt" FROM transaction
WHERE "deletedAt" IS NOT NULL ORDER BY "deletedAt" DESC LIMIT 10;
```

A restore is for when much of the data is wrong or lost.

## Backups

- **The last six hours:** Neon keeps the database's history for 6 hours (the Free plan).
  In the Neon Console, the project's restore page rolls the `production` branch back to
  any moment in that window. Everything written after that moment is undone too, so to
  only _look_ at old data, create a branch from that moment instead (Branches > New
  branch, from a past point in time) and delete it afterwards. Neon keeps a copy of the
  branch from before a restore as another branch: delete it once you're sure (Free allows
  10 branches).
- **Anything older:** a full backup with `npm run db:backup`
  ([`scripts/backup-db.mjs`](../scripts/backup-db.mjs)).
  1. In `.env`, set `BACKUP_DATABASE_URL` to the production `DIRECT_URL` (Neon's direct,
     not pooled, connection string), as it is in Vercel. Vercel doesn't show it again: in
     Neon, the project > Connect, branch `production`, Connection pooling off. It is
     never printed.
  2. `npm run db:backup` writes `backups/ourfinance-<date>-<time>.dump`. `backups/` is
     git-ignored. It never overwrites an earlier backup, and a failed one leaves no file.
- **When:** once a month (a monthly reminder on the 1st), and before a risky migration:
  one that drops or changes a column or a table that has data.
- **Neon's certificate is always checked**, whatever `sslmode` the URL has:
  `verify-full`, against Node's list of certificate authorities. (The `postgres` image has
  none, and `sslmode=require` alone would accept any server.) The `sslaccept=strict` that
  `DIRECT_URL` has for Prisma is left out, since `pg_dump` refuses it.
- **A backup is secret:** it holds all the financial data, the two emails and the
  sessions. Keep it on your own computer only: not in git, not in GitHub Actions, not in
  a shared or synced folder.

## Restore

Always into a new, empty database, never over the one the app uses. Check it, and only
then switch the app to it.

1. **Create an empty database:** Neon Console > the project > branch `production` >
   Databases > New database (for example `restore_20270101`), owner `neondb_owner`. To
   try a backup out, a new database in the local Docker one works too
   (`docker exec ourfinance-db psql -U postgres -c "CREATE DATABASE restore_test"`).
2. **Restore into it:** in `.env`, set `RESTORE_DATABASE_URL` to its direct connection
   string (Connect > the new database, Connection pooling off), then

   ```sh
   npm run db:restore -- backups/ourfinance-<date>-<time>.dump
   ```

   [`scripts/restore-db.mjs`](../scripts/restore-db.mjs) refuses a database that already
   has tables, reads the whole backup before restoring anything, and restores in one
   transaction: on any error, nothing is restored. It checks Neon's certificate the same
   way as the backup. Then it prints each table's number of rows. Remove
   `RESTORE_DATABASE_URL` from `.env` afterwards.

   Neon (Postgres 16.16) marks columns with its own `pg_attver` option, which `pg_dump`
   writes into the backup and a plain Postgres refuses (`unrecognized parameter
   "pg_attver"`). The restore leaves out only those statements, and says how many; the
   backup file itself is kept as `pg_dump` wrote it.
3. **Check it:** the row counts (`transaction`, `transaction_audit_event`, `category`,
   `payment_method`, `member`), and when the latest transactions were saved, in Neon's SQL
   Editor on the new database:

   ```sql
   SELECT "transactionDate", "updatedAt" FROM transaction ORDER BY "updatedAt" DESC LIMIT 10;
   ```
4. **Switch production to it.** First agree that nobody uses the app meanwhile, not even
   to sign in: a Vercel app can't be paused on Hobby, and anything saved now goes to the
   old database. Then in Vercel > Settings > Environment Variables, Production:
   - `DATABASE_URL`: the new database's **pooled** string, with
     `sslmode=verify-full`.
   - `DIRECT_URL`: its direct string, with `sslmode=verify-full&sslaccept=strict`.

   Redeploy (Deployments > the latest Production one > Redeploy). Its build runs the
   migrations, already applied, and the seed, which adds nothing. Sessions came with the
   backup, so a session started after it means signing in again. Anything saved after the
   backup is only in the old database. In both, list what changed after the backup's
   time: transactions (added, edited, deleted), categories and payment methods (added,
   renamed, turned off) and members' settings, by `updatedAt`. Redo in the app whatever is
   missing. Keep the old database until that comparison is done and you're sure.

Tested on 2026-12-12:

- **With Production:** a backup of Production (Neon, `verify-full`), restored into an
  empty local database: the same row count as Production in every table, the same
  triggers, CHECK constraints and function, and Prisma saw it as up to date. This is what
  found the `pg_attver` statements: 104, one per column.
- **With the local database:** the same counts; restoring again into the now full
  database was refused; a cut-off backup restored nothing. A backup taken against a
  server whose certificate isn't trusted fails and leaves no file.

The image is `postgres:16` because the Neon project runs Postgres 16, and the tools must be
at least as new as the server. If Neon's version is raised, raise it in
[`scripts/pg-docker.mjs`](../scripts/pg-docker.mjs) and in `docker-compose.yml`.

## Monitoring

Nothing watches the app on its own: it's two people, who notice. Where to look when
something is wrong:

- **[`/api/health`](https://ourfinance-ten.vercel.app/api/health):** `{"status":"ok"}`
  when the app reaches the database, 503 otherwise.
- **Vercel:** Deployments (each one's build log), and Logs for the running app. Hobby
  keeps runtime logs for **one hour** only, so look soon after a problem, or reproduce it.
  The app logs only what failed, never financial data or secrets (spec 23).
- **Neon:** Monitoring (one day of history), and the usage page: compute hours, storage,
  transfer.
- **Pusher:** the app's Overview: connections and messages. If real time stops, the app
  still works, and a screen catches up when it comes back to the app.
- **After every deployment:** the build log shows `prisma migrate deploy` ("No pending
  migrations to apply", or the ones it applied) and the seed, with no SSL warning.
