# Acceptance criteria: where each one is checked

The V1 acceptance criteria of spec section 29, each with the automated tests that check it
and the check on the live site. Gone through on **2026-12-12**, in Phase 12.

- **Unit:** `src/**/*.test.ts`. **Integration:** `tests/integration` (a real Postgres, the
  test database). **E2E:** `tests/e2e` (Playwright, the production build, on a computer
  and at the iPhone SE's size). All of them run in CI on every push and Pull Request.
- **Live** checks are on https://ourfinance-ten.vercel.app, with the real Google accounts:
  the Phase 11 check of every screen on a computer and in iPhone emulation, and the
  Phase 12 live check below, on both iPhones.

## Sign-in

| #   | Criterion                                                                            | Automated tests                                                                                                                                                                                                                                        | Live                                            |
| --- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| 1   | Only the two allowed Google accounts can sign in; an unverified email is refused      | integration `auth.test.ts` ("allows the two configured emails when Google verified them", "rejects an allowed email that Google did not verify", "rejects any other email", "blocks creating a user that is not on the allowlist"); unit `allowlist.test.ts`; E2E `auth.spec.ts` "a forged session cookie does not get in" | Phase 11 (Dor); Phase 12 (Maayan)               |
| 2   | A removed user is blocked at their next request                                      | integration `current-user.test.ts` "signs out a user whose email was removed from the allowlist", `auth.test.ts` "refuses a session once the user..."; E2E `auth.spec.ts` "a user whose email is no longer allowed is signed out"                    | —                                               |
| 3   | The login page says what the app is, and links to the privacy page                   | E2E `auth.spec.ts` "the login page says what the site is and that Google handles the password", "the privacy policy is public and linked from the login page"                                                                                        | Phase 11; Google's consent screen links to both |

## Transactions and permissions

| #   | Criterion                                                                                  | Automated tests                                                                                                                                                                                                                                                                                 | Live                    |
| --- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| 4   | Personal and shared incomes and expenses can be created, edited and deleted                | integration `transactions.test.ts` (creating, editing, deleting); E2E `transactions.spec.ts` (the form, editing, deleting)                                                                                                                                                                      | Phase 12                |
| 5   | A shared income belongs to whoever received it, and shows in their personal incomes        | integration `overview.test.ts` "a shared income counts for whoever received it (spec 11.2)"; E2E `transactions.spec.ts` "adds a shared income that the partner received"                                                                                                                       | Phase 12                |
| 6   | The partner's personal transactions are never shown one by one, but are in the sums        | integration `transactions.test.ts` "the partner's personal transactions can't be seen, edited or deleted", `transaction-list.test.ts` "no filter reaches the partner", `overview.test.ts`; E2E `transactions.spec.ts` "the partner's personal transaction can't be opened or listed", `overview.spec.ts` "the partner's overview: their personal sums, with no way to a transaction" | Phase 12                |
| 7   | Shared transactions are open to both, editing and deleting included                        | integration `transactions.test.ts` "a shared one, by either member: records what changed", `actions-auth.test.ts` "can't change or delete Dor's personal transaction, but can a shared one"; E2E `transactions.spec.ts` "a shared transaction the partner paid"                               | Phase 12                |
| 8   | Personal ↔ shared follows spec 3.4, with no silent change of owner                         | unit `rules.test.ts` (ownership); integration `transactions.test.ts` (shared and personal), `database.test.ts` (ownership CHECKs); E2E `transactions.spec.ts` "a personal transaction becomes shared", "a shared one becomes personal of whoever made it so, with their payment method"        | —                       |
| 9   | A conflicting edit is refused, overwriting nothing                                         | integration `transactions.test.ts` "from an old version is refused, and doesn't overwrite", "by both at once: one succeeds"; E2E `transactions.spec.ts` "a conflicting edit is refused, loads the latest, and can then be saved", `realtime.spec.ts` "a field both changed isn't saved over silently" | —                       |
| 10  | Permissions are enforced on the server                                                     | integration `actions-auth.test.ts` (every action without a session, and as Maayan on Dor's data), `realtime.test.ts` (the channel's permission), `current-user.test.ts`; E2E `realtime.spec.ts` "is refused when signed out"; the security review below                                     | Phase 12 (APIs: 401/403 without a session) |

## Overviews and lists

| #   | Criterion                                                                          | Automated tests                                                                                                                                                                                         | Live     |
| --- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| 11  | Each sees their own personal overview and the partner's overview                   | integration `overview.test.ts`; E2E `overview.spec.ts` "the personal overview adds up the month...", "the partner's overview...", "a partner who hasn't signed in yet has an empty overview that says so" | Phase 11 |
| 12  | The shared overview shows shared expenses, not split by who paid                   | integration `overview.test.ts` "the shared month: everything shared, whoever paid, and nothing personal"; E2E `overview.spec.ts` "the shared overview: everything shared, not who paid..."              | Phase 11 |
| 13  | The month picker works, with the year, and no future months                        | unit `months.test.ts`, `month.test.ts` "shows a month there can be transactions in, or the current one"; E2E `overview.spec.ts` "moves between months, kept in the address"                           | Phase 11 |
| 14  | "All transactions" has "mine" and "shared", with filters, sorting and paging by the server | unit `list-query.test.ts`; integration `transaction-list.test.ts`; E2E `transaction-list.spec.ts`                                                                                                   | Phase 11 |

## Categories and payment methods

| #   | Criterion                                                                                     | Automated tests                                                                                                                                                                                                  | Live     |
| --- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| 15  | Managed, turned off and back on; each member manages only their own payment methods          | integration `settings.test.ts` (categories, payment methods), `actions-auth.test.ts` "can't rename or turn off Dor's payment methods"; E2E `settings.spec.ts` "add, rename, turn off and back on", "each user sees and manages only their own" | Phase 11 |
| 16  | An inactive item isn't offered for new transactions, and stays on existing ones               | integration `transactions.test.ts` "can keep a category and payment method turned off since, but not choose them"; E2E `transactions.spec.ts` "keeps a category and a payment method that were turned off" | —        |
| 17  | The last active item can't be turned off                                                       | integration `settings.test.ts` "can't turn off the last active one of a type", "can't lose their last active one to two people turning off the last two at once"; E2E `settings.spec.ts` (both lists)     | —        |

## History and notifications

| #   | Criterion                                                                                   | Automated tests                                                                                                                                                                                                        | Live     |
| --- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| 18  | Shared transactions have a change history, deleting and personal ↔ shared included          | unit `rules.test.ts` (history); integration `transactions.test.ts`, `database.test.ts` (history can't be changed); E2E `transaction-list.spec.ts` "the change history of a shared transaction"                           | Phase 12 |
| 19  | Deleting asks first                                                                          | E2E `transactions.spec.ts` "asks first, with the focus on cancel"                                                                                                                                                     | —        |
| 20  | Notifications are kept, read separately by each member, and made only when turned on        | integration `notifications.test.ts`, `database.test.ts` (notifications); E2E `notifications.spec.ts` (the bell, marking read, "none when the partner turned notifications off"), `settings.spec.ts` (the switch)          | Phase 12 |

## Sync, connection and devices

| #   | Criterion                                                                                  | Automated tests                                                                                                                                                                                                                      | Live                         |
| --- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------- |
| 21  | Data and notifications update in real time, and when coming back to the app                | unit `channel.test.ts`, `refresher.test.ts`; integration `realtime.test.ts`; E2E `realtime.spec.ts` (coming back, the bell's count)                                                                                                | Phase 12, two iPhones: passed |
| 22  | Being offline is shown clearly and blocks saving; reconnecting catches up                  | unit `refresher.test.ts`; E2E `realtime.spec.ts` "says so, blocks saving, and catches up when it's back", "a save that can't reach the server keeps the form..."                                                                     | Phase 12, iPhone: passed     |
| 23  | Every screen works on a computer and on an iPhone, in Hebrew and right to left             | E2E, every spec on a computer and the `@mobile` ones at the iPhone SE's size (375×667); `home.spec.ts` "the home page is in Hebrew, right to left"; `auth.spec.ts` "...redirect to the Hebrew, right-to-left login page"             | Phase 11 (computer, iPhone emulation); Phase 12 (iPhones): passed |
| 24  | Tap targets are 44×44 on a phone; the accessibility check passes on every screen and dialog | E2E `home.spec.ts` (every page: axe, and tap targets on a phone); axe and tap targets in the dialogs of `transactions.spec.ts`, `transaction-list.spec.ts`, `settings.spec.ts`, `notifications.spec.ts`, `overview.spec.ts`, `realtime.spec.ts` | Phase 11 (iPhone emulation)  |
| 25  | The app installs on the home screen, with its name and icon                                | E2E `pwa.spec.ts` (manifest, icons, `appleWebApp`)                                                                                                                                                                                   | Phase 12, both iPhones: passed |

## Operations

| #   | Criterion                                     | Automated tests / how                                                                                                                                                                                          | Live                               |
| --- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| 26  | Backup and restore were tested                | [`operations.md`](operations.md): tested on 2026-12-12 with the local database (same rows, triggers and checks; a full database refused; a cut-off backup restored nothing; an untrusted certificate refused) | 2026-12-12: a backup of Production, restored into an empty local database with Production's row counts in every table |
| 27  | Every required check passes, and it deploys   | CI "Lint, types, tests and build" on every push and Pull Request, required by the `main` ruleset and by Vercel's Deployment Check                                                                              | Every merge since Phase 11         |

## Security review

Done on **2026-12-12**, against spec section 23:

- **Every way in checks the session on the server:** the three Server Action files call
  `requireUser()` first, the API routes `getCurrentUser()` (401 / 403 without a session,
  checked on Production too), and every app page goes through the layout's
  `requireUser()`. The proxy only redirects early; it isn't the check.
- **Each query is limited to what the member may see or change:** single transactions only
  through `visibleTo()` (shared ones and one's own personal ones); the partner's personal
  ones only as sums; payment methods by `memberKey`; notifications by `recipientKey`. A
  personal transaction's owner is set on the server, whatever the browser sent.
- **Input:** zod for transactions and names, and type checks of every other argument,
  before the database.
- **No secrets in the browser:** the E2E build's `.next/static` has none of the test
  secrets, emails or database URLs; only `NEXT_PUBLIC_PUSHER_*` are public by design.
- **Pusher** carries only a revision number, on one private channel that needs a session.
- **Logs:** two `console.error`s (the health check, a failed Pusher send), with the error
  only: no tokens, emails or amounts.
- **Headers** on every response in Production: CSP `frame-ancestors 'none'`,
  `X-Frame-Options`, HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, no
  `x-powered-by`; HTTP redirects to HTTPS.
- **Sign-in:** only the two allowed, verified Google emails; rate limited in the database.
- **Database connections** check Neon's certificate: the app and the seed (`pg`,
  `verify-full`), the migrations (`sslaccept=strict`), the backup and the restore.
- **`npm audit`:** 0 vulnerabilities.

Nothing needed fixing.

## Phase 12 live check

On both iPhones, in the installed app, with Production and real transactions. Done on
2026-12-12: everything passed.

1. **Maayan's first sign-in:** the welcome screen, her payment methods. Passed.
2. **Installed on both iPhones** (Safari, Share > Add to Home Screen): named OurFinance,
   with the logo, opening without Safari's bars. Passed, with one thing to fix (below).
3. **Real time:** a shared transaction added on one phone shows on the other at once;
   the other's bell counts it, and opening a notification opens the transaction. Both
   ways. Passed.
4. **Coming back:** with one phone's app in the background, a change on the other shows
   when it's opened again. Passed.
5. **Offline:** in airplane mode the notice shows and saving is blocked; back online, it
   catches up. Passed.
6. **Personal stays personal:** a personal transaction of one shows on the other phone
   only in the partner's sums, with no notification. Passed.
7. **The backup:** done on 2026-12-12 (criterion 26).

Found and fixed: in the installed app the bottom navigation sat on the iPhone's home
indicator, a short page scrolled a little, taking the header into the blur under the
status bar, and a full-screen form's buttons sat on the home indicator. The viewport had
no `viewport-fit=cover`, so `env(safe-area-inset-bottom)` was 0; the room above the
header was its margin, which passed through to the body, whose minimum height is the
screen's (Chakra's `100dvh`); and the full-screen dialogs had no safe-area padding. Found
again after the first fix, on 2026-12-13; both fixed, checked on both iPhones the same day.
