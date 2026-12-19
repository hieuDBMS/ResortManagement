# 0008. Fewer, hedged and earlier reads from Supabase

- Status: accepted; what loads ahead is changed by [ADR 0013](0013-fit-the-free-plans.md)
- Date: 2026-12-18
- Builds on: [ADR 0007](0007-private-cache-and-keep-alive.md)

## Context

After ADR 0007 the console still felt slow, most of all "Khoản thu", "Khoản
chi" and "Báo cáo thu chi". Measured on the development machine against the
hosted project (Singapore):

- The database is not the cause: reads take 1–2 ms in PostgreSQL.
- The network is: 2 of 15 pings to Supabase were lost (none to the local
  router). One request usually takes 100–150 ms, but a lost packet
  adds 300 ms to several seconds.
- "Khoản thu" and "Khoản chi" sent seven requests each and waited for the
  slowest. Alone, a request took 148 ms (median); seven together took 498 ms,
  and 1.7 s at the 90th percentile.
- Five of the seven read the catalogues, which are the same for all staff and
  hardly ever change.

## Decision

- `getCatalogs()` checks the caller with `getCurrentUser()`, then reads a copy
  shared by all staff (`"use cache"`, refreshed after 10 minutes), using the
  secret key. The catalogues hold names only, no balances or other money data.
  Without `SUPABASE_SECRET_KEY` it reads with the user's session, as before.
- `supabaseFetch` sends a GET once more if it has no full answer after 250 ms, and
  uses the first answer (`src/lib/supabase/hedge.ts`). Writes are never sent
  twice. `is_manager()` is called with GET so that it is covered too.
- The links to the dashboard, the report, incomes and expenses, and to the
  previous period, load their data shortly after the screen opens (`eager` on
  `NavLink`). This replaces the rule of ADR 0007 to load only on hover for
  these links; all other links keep it.
- Vercel runs the functions in Singapore (`sin1` in `vercel.json`), next to the
  database. The default region is in the United States.

Rejected: one SQL function per screen, which needs a migration for every
change of a screen and saves little once the catalogues are shared.

## Consequences

- A catalogue changed directly in the database can take 10 minutes and one
  more visit to appear. A future screen that edits catalogues must call
  `updateTag(CATALOG_TAG)`.
- Opening a screen causes some reads that may not be used. Mark only screens
  that people open all day as `eager`.
- A read that really takes longer than 250 ms runs twice.
- `next dev` does not load links ahead, so it stays slower than production.
  Judge speed with `npm run build` and `npm start`.
