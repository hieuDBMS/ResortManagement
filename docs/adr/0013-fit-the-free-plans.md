# 0013. Stay within the free plans of Vercel and Supabase

- Status: accepted
- Date: 2026-12-19
- Changes: [ADR 0008](0008-fewer-and-hedged-supabase-reads.md) (what loads ahead)
- Builds on: [ADR 0012](0012-exchange-rates-and-no-message-broker.md)

## Context

The app runs on Vercel Hobby and Supabase Free (NFR-12). Monthly allowances that
matter, read on 2026-12-19 from the providers' pages:

| Allowance | Free | When it is used up |
|-----------|------|--------------------|
| Vercel CPU time | 4 hours | The project can be paused, up to 30 days |
| Vercel function calls, CDN requests | 1 million each | The same |
| Vercel runtime cache | 1 million reads, 200,000 writes (8 KB each) | The cache stops |
| Supabase data sent out | 5 GB | Not stated |
| Supabase database | 500 MB | Not stated |

A session of six screens was measured on a production build with 10 made-up
records per day over two years, one minute per screen:

| | Before | After |
|---|-------|-------|
| Requests to the server | 99 | 35 |
| Requests to Supabase | 218 | 92 |
| Data read from Supabase (not compressed) | 12.5 MB | 2.9 MB |
| CPU time of the server | 8.5 s | 4.2 s |

In both runs the expenses screen failed on the made-up data (not on real data), so
its own cost is missing from both columns.

Most of the work was loading screens ahead that nobody opened: the report and
the dashboard read 6 to 13 months of records, again on every screen change.

## Decision

- A link loads nothing ahead by itself. Pointing at it or touching it loads the
  screen with its data. Exceptions (`preload` of `NavLink`): incomes and expenses
  load their data, as they are small and used all day; the dashboard and the
  report load only their frame.
- The finance catalogues use `"use cache: remote"`, because function instances do
  not share memory: one cache read instead of five queries.
- Exchange rates for open screens come from `/api/exchange-rates`, which is
  public, skips the proxy and is kept by the CDN for a minute. No function runs
  for most requests.
- No service is added that has its own free allowance to watch.

Rejected:

- **Keeping finance records in the shared cache**: it would bypass row level
  security (ADR 0007).
- **Keeping screens for longer than a minute**: staff would see each other's
  entries later (NFR-08).
- **Totals computed in SQL**: less data per report, but a migration for each change
  of the report. Reconsider when a report reads more than about 10,000 records.

## Consequences

- Clicking the report or the dashboard took as long as before in the
  measurement (0.4–0.5 s), without pointing first; on a slow network the wait is
  more noticeable than when it was loaded ahead.
- At 0.7 s of CPU time per screen, 4 hours are roughly 20,000 screens a month. This is
  an estimate from a development machine: check Usage in Vercel after a week.
- Vercel's terms allow the Hobby plan for personal or non-commercial use only, and
  Supabase Free has no backups and pauses after a week without use. See
  [deployment.md](../deployment.md).
