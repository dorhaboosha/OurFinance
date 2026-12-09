# Free tiers and their limits

OurFinance runs on free plans only (spec 20.4). This page lists the limits that matter,
checked on 2026-12-09 on the providers' pages, and what two people entering their income
and expenses actually need. Plans change: check the providers' pages before relying on a
number.

## Summary

| Service        | Plan        | The limit that could matter                             | Our use (estimate)                      |
| -------------- | ----------- | ------------------------------------------------------- | --------------------------------------- |
| Vercel         | Hobby       | 1M function invocations, 4 h active CPU, 100 GB a month | A few thousand requests a month         |
| Neon           | Free        | 100 CU-hours of compute, 1 GB storage per project       | Tens of hours; a few MB a year          |
| Pusher         | Sandbox     | 200,000 messages a day, 100 concurrent connections      | Tens of messages a day; 2–4 connections |
| GitHub Actions | Public repo | Free minutes for public repositories                    | About 10 minutes per push               |
| Google OAuth   | Free        | 100 test users while "Testing"; no cost                 | 2 users                                 |

Nothing is close to a limit. The first one to watch would be Neon's compute hours, if the
database stopped scaling to zero: when they run out, Neon suspends the compute and refuses
connections until the next month (or an upgrade), so the app can't load or save anything
until then. The Neon console shows the hours used so far.

The limit that does matter is not a quota: **Neon Free keeps only 6 hours of history**, so
a mistake noticed the next day can't be undone from Neon. That is why spec 27 adds a full
backup (`npm run db:backup`). It comes in step 12 and doesn't exist yet; until then,
Neon's 6 hours are the only way back.

## Vercel (Hobby)

- For personal use: OurFinance is a private app for two people.
- 1,000,000 function invocations, 4 hours of active CPU (time actually computing, not
  waiting for the database), 360 GB-hours of memory, 100 GB of fast data transfer and
  10 GB of fast origin transfer a month. A function runs for at most 300 seconds.
- 100 deployments a day, one build at a time, 45 minutes per build. A push to `main` or
  a Pull Request is one deployment.
- One function region: `fra1` (Frankfurt, [`vercel.json`](../vercel.json)), next to Neon.
- Over a limit, Hobby doesn't bill: the feature stops until 30 days have passed.
- Sources: [Hobby plan](https://vercel.com/docs/plans/hobby),
  [limits](https://vercel.com/docs/limits).

## Neon (Free)

- Per project: 100 CU-hours of compute a month, 1 GB of storage, 5 GB of public network
  transfer. Up to 10 branches (we use two: `production` and `preview`).
- The compute scales to zero after 5 minutes without queries (can't be turned off on Free)
  and wakes in about a second: the first request after a quiet time is a little slower.
  Two people opening the app a few times a day keep it asleep most of the time.
- History (instant restore to any moment): 6 hours, up to 1 GB of changes. Not enough for
  financial data on its own; hence the planned backup above.
- Out of compute hours or transfer, the compute is suspended until the next month:
  connections are refused. Nothing is deleted, and Free never bills.
- Over 1 GB, writes fail. Every transaction, history event and notification is a small
  row: years of entries are a few MB, and nothing is ever deleted (spec 23).
- Sources: [Free plan limits](https://neon.com/faqs/free-plan-limits-and-quotas),
  [plans](https://neon.com/docs/introduction/plans), [pricing](https://neon.com/pricing).

## Pusher Channels (Sandbox)

- 200,000 messages a day and 100 concurrent connections. Each saved change sends one
  message (`data-changed`), delivered to each connected screen (each delivery counts).
- Pusher emails a warning when an account comes near a limit. The app works without
  Pusher anyway: a screen catches up when it comes back to the app (spec 15.2).
- Source: [Channels pricing](https://pusher.com/channels/pricing).

## GitHub Actions

- Standard GitHub-hosted runners are free for public repositories. The CI runs on every
  push and Pull Request, about 10 minutes each.
- Source: [billing for GitHub Actions](https://docs.github.com/en/billing/managing-billing-for-your-products/managing-billing-for-github-actions/about-billing-for-github-actions).

## Google sign-in

- Google sign-in (OAuth) costs nothing. The scopes are non-sensitive
  (`openid email profile`), so no Google verification is needed.
- While the consent screen is "Testing", only listed test users (up to 100) can sign in.
  Production publishes it ("In production", as in OurBasket and Our Calendar): any Google
  account can reach the consent screen, and the app's allowlist still lets in only the two
  emails.
