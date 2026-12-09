# OurFinance

Income and expenses for two people (Dor and Maayan), in Hebrew and right-to-left. Each
of us keeps our own personal transactions, and we share the joint ones. The other
person's personal transactions are visible only as totals by category and month.

> **Status:** Steps 1–10 of 12: the project setup (Next.js, Chakra UI in RTL, Hebrew
> text, security headers, tests and CI), the database (Prisma, tables, constraints, seed),
> sign-in with Google for the two allowed accounts, the app shell with navigation and
> settings, transactions (adding, editing, deleting, and moving between personal and
> shared), the transaction list with filters, search and change history, the three
> monthly overviews with charts, in-app notifications of changes to shared transactions,
> real-time updates with connection handling, and installing it as an app (PWA, logo and
> icons). Next: preparing the deployment (Neon, Pusher, Vercel). See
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
| Coming   | Vercel + Neon (Frankfurt)                                                                                             |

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

## Working on it

Each step on its own branch, merged into `main` only through a Pull Request with green
CI. No secrets, emails or payment methods in the code or in git: the repository is
public.
