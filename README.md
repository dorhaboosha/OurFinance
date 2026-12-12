# OurFinance

Income and expenses for two people (Dor and Maayan), in Hebrew and right-to-left. Each
of us keeps our own personal transactions, and we share the joint ones. The other
person's personal transactions are visible only as totals by category and month.

> **Status:** V1 complete, all 12 steps: the project setup (Next.js, Chakra UI in RTL,
> Hebrew text, security headers, tests and CI), the database (Prisma, tables, constraints,
> seed), sign-in with Google for the two allowed accounts, the app shell with navigation and
> settings, transactions (adding, editing, deleting, and moving between personal and
> shared), the transaction list with filters, search and change history, the three
> monthly overviews with charts, in-app notifications of changes to shared transactions,
> real-time updates with connection handling, installing it as an app (PWA, logo and
> icons), the deployment (Vercel, Neon, Pusher), and hardening: a security review,
> backups and restore ([`docs/operations.md`](docs/operations.md)), and the acceptance
> checks ([`docs/acceptance.md`](docs/acceptance.md)), on both iPhones. See
> [`OurFinanceSpec.md`](OurFinanceSpec.md) for the full spec and the decision log, and
> [`docs/discovery.md`](docs/discovery.md) for the plan (both in Hebrew).

## Tech stack

| Area     | Choice                                                                                                                |
| -------- | --------------------------------------------------------------------------------------------------------------------- |
| App      | [Next.js 16](https://nextjs.org) (App Router, Cache Components), React 19, TypeScript (strict)                        |
| UI       | [Chakra UI 3](https://chakra-ui.com), Hebrew text via [next-intl](https://next-intl.dev)                              |
| Charts   | [Recharts](https://recharts.org)                                                                                      |
| Database | PostgreSQL 16 with [Prisma 7](https://www.prisma.io) (`@prisma/adapter-pg`)                                          |
| Tests    | [Vitest](https://vitest.dev), [Playwright](https://playwright.dev), [axe-core](https://github.com/dequelabs/axe-core) |
| Auth     | [Better Auth](https://www.better-auth.com) with Google                                                                |
| Sync     | [Pusher Channels](https://pusher.com/channels) (a private channel; events carry no data)                              |
| Hosting  | [Vercel](https://vercel.com) (Hobby) + [Neon](https://neon.tech) (Free), both in Frankfurt                            |

## Running locally

**Requirements:** Node.js 24, npm, Docker Desktop, and Google Chrome (for the end-to-end
tests).

```bash
npm install                # also generates the Prisma client
cp .env.example .env       # the database URLs already match the Docker database
npm run db:up              # Postgres 16 in Docker, on host port 5438
npm run db:migrate         # apply migrations, and regenerate the Prisma client
npm run db:seed            # the two members and the default categories (safe to run again)
npm run dev                # http://localhost:3000
```

In `.env`, fill in:

- `BETTER_AUTH_SECRET`: any random string of 32+ characters:
  `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`
- `USER_EMAIL_DOR`, `USER_EMAIL_MAAYAN`: the two Google accounts allowed to sign in.
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`: an OAuth client of type "Web application"
  in the Google Cloud project "OurFinance", with the JavaScript origin
  `http://localhost:3000` and the redirect URI
  `http://localhost:3000/api/auth/callback/google`.
- `PUSHER_*` and `NEXT_PUBLIC_PUSHER_*` (optional): the keys of a Pusher Channels app for
  development, so a change on one device shows on the other at once. Without them the
  app works the same, and a screen catches up when it comes back to the app.

`npm run db:studio` opens Prisma Studio, to look at local data. `npm run db:down` stops
the database (the data stays in a Docker volume). The Docker container also has a
separate `ourfinance_test` database, which the integration tests use.

## Checks

The same ones CI runs on every push and Pull Request:

```bash
npm run format:check       # Prettier (npm run format to fix)
npm run lint               # ESLint
npm run typecheck          # TypeScript
npm test                   # unit and integration tests (Vitest; needs npm run db:up)
npm run test:e2e           # builds the app and runs the browser tests on port 3300,
                           # desktop and phone-sized, in the installed Chrome
```

## Project layout

```
messages/he.json           all UI text
src/app/                   routes
src/components/            UI components
src/config/app.config.ts   non-secret settings: locale, time zone, colors, users, limits
src/modules/               business logic by area
src/lib/                   shared helpers: the Prisma client, name normalization
prisma/                    schema, migrations (with hand-written CHECKs and triggers), seed
tests/integration/         Vitest tests against the test database
tests/e2e/                 Playwright tests
```

## Installing on a phone

OurFinance installs as an app (a PWA, spec 19): it gets its own icon on the home screen
and opens in its own window, without the browser's bar.

- **iPhone (Safari):** open the site, then Share (the square with an arrow) → "Add to Home
  Screen" → "Add". The iPhone never offers it by itself.
- **Android (Chrome):** open the site, then the menu (⋮) → "Install app" (or "Add to home
  screen"). Chrome may also offer it in a banner.

It still needs the internet: there is no offline mode. If the connection drops while the
app is open, a notice says so and saving waits; opening the app without a connection
shows the browser's own error page instead.

**The logo:** [`public/logo.svg`](public/logo.svg), the shekel sign, is the only source.
The favicon is the SVG itself; every PNG (the 32×32 favicon, also served as
`/favicon.ico`, 192 and 512, the maskable 192 and 512 that Android crops to its own
shape, and the iPhone's 180) is made from it by
[`src/app/icons/[name]/route.tsx`](src/app/icons/[name]/route.tsx), at build time. To
change the logo, replace the SVG: keep its background the brand color, and the drawing
within the middle 80% circle. The manifest is [`src/app/manifest.ts`](src/app/manifest.ts).

## Deployment

[Vercel](https://vercel.com) (Hobby) runs the app; [Neon](https://neon.tech) (Free) is
the database, both in Frankfurt. The free tiers' limits, and how far we are from them,
are in [`docs/free-tier-limits.md`](docs/free-tier-limits.md).

- [`vercel.json`](vercel.json): functions in `fra1` (Frankfurt, next to Neon), and the
  build command `npm run vercel-build`.
- [`scripts/vercel-build.mjs`](scripts/vercel-build.mjs) builds the app and then, in
  Production only, runs `prisma migrate deploy` and the seed (safe to run again). A
  broken build never touches the database; a failed migration fails the deployment, and
  the previous one keeps serving. Migrations must therefore work with the code already
  running. The build itself never reaches the database.
- Production: **https://ourfinance-ten.vercel.app** (Vercel project `ourfinance`; Neon
  project `ourfinance`, branch `production`).
- Every push to `main` deploys to Production. `main` only takes Pull Requests whose CI
  passed, and a Vercel Deployment Check keeps the Production address on the previous
  version until the CI check "Lint, types, tests and build" passes on `main` too. The
  build, and with it the migrations, doesn't wait for it: another reason migrations must
  work with the code already running.
- Every Pull Request gets a Preview deployment, with its own database (the Neon branch
  `preview`), never the Production one. Google sign-in doesn't work there (its address
  changes), so only the login and privacy pages can be checked; sign-in is checked
  locally and in Production.
- [`/api/health`](src/app/api/health/route.ts) answers `{"status":"ok"}` when the app
  reaches the database, and 503 otherwise.

One-time setup (spec 24: everything for Production is separate from development):

1. **Neon:** a project `ourfinance`, Postgres 16, region AWS Frankfurt
   (`aws-eu-central-1`). Its default branch, `production`, is Production. Copy the pooled
   connection string (host contains `-pooler`) for `DATABASE_URL` and the direct one for
   `DIRECT_URL`. In both, change `sslmode=require` to `sslmode=verify-full`: the same
   check today, stated explicitly (the `pg` driver warns that `require` gets weaker in its
   next major version). To `DIRECT_URL` also add `&sslaccept=strict`: migrations run in
   Prisma's own engine, which ignores `verify-full` and accepts any certificate unless
   told otherwise (`pg` ignores the extra setting).
2. **Pusher:** a separate Channels app for Production (cluster `eu`), so local runs
   never send events to the phones.
3. **Vercel:** import the GitHub repository (framework Next.js; Node.js 24 comes from
   `package.json`), and set the Production variables from [`.env.example`](.env.example):
   the Neon strings, a new `BETTER_AUTH_SECRET`, the two `USER_EMAIL_*`, and the
   production Pusher app (`PUSHER_*` and `NEXT_PUBLIC_PUSHER_*`). The first deployment
   creates the tables, the two members and the default categories. Note the address
   Vercel gave the project (Settings > Domains).
4. **Google Cloud** (project "OurFinance"): a second OAuth client, "OurFinance
   production", with the JavaScript origin `https://<address>` and the redirect URI
   `https://<address>/api/auth/callback/google`. Branding: home page `/login`, privacy
   policy `/privacy`, authorized domain `<address>`, no logo (a logo needs Google's
   verification). Publish the app ("In production"). Then in Vercel set
   `BETTER_AUTH_URL` (`https://<address>`), `GOOGLE_CLIENT_ID` and
   `GOOGLE_CLIENT_SECRET` for Production, and redeploy. Google shows a client secret only
   once, when it's created; to replace one, "Add secret", update `GOOGLE_CLIENT_SECRET`
   in Vercel, redeploy, check sign-in, then disable and delete the old secret.
5. **Right after the first deployment, before anyone signs in:** a Neon branch `preview`
   (from `production`, with its data, so it has the tables, the members and the default
   categories; auto-delete: never). Made then, it copies no transactions. In its SQL
   Editor, `DELETE FROM "user"; DELETE FROM "verification";` makes sure no accounts or
   sessions came with it. A branch also copies the database roles with their passwords,
   so reset the owner role's password (`neondb_owner`) on `preview` (Roles; this branch
   only). The Preview
   variables are its connection strings and a separate `BETTER_AUTH_SECRET` (Better Auth
   refuses to start without one, even on the login page). Preview doesn't inherit the
   Production variables, and the Production secrets stay Production-only.
6. Vercel > Settings > Build and Deployment > Deployment Checks: add the GitHub check
   "Lint, types, tests and build".

## Backups

`npm run db:backup` backs up the production database to `backups/` (git-ignored), and
`npm run db:restore` restores a backup into a new, empty database. Once a month and before
a risky migration; how, and how to switch production to a restored database, is in
[`docs/operations.md`](docs/operations.md).

## Working on it

Each step on its own branch, merged into `main` only through a Pull Request with green
CI. No secrets, emails or payment methods in the code or in git: the repository is
public.
