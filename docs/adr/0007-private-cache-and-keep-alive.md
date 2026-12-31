# 0007. Cache screens per user and keep Supabase connections open

- Status: accepted; the browser keeps a screen for five minutes since [ADR 0032](0032-kept-screens-open-at-once.md)
- Date: 2026-12-18

## Context

The console felt slow. Measured causes:

- Node closes idle connections after 4 seconds, so most clicks paid for new
  TCP and TLS handshakes. Five parallel reads of the hosted project took
  1.1–3.6 s; with open connections 0.2–0.9 s.
- Screens first asked for the role, then for the data, and read some data twice.
- Nothing was kept in the browser, so going back to a screen loaded it again.
- Lists drew every row of the month, with a menu and a tick box each.

Finance data is private and must be right after every save.

## Decision

- Server-side Supabase clients use `supabaseFetch` (the `undici` package), which
  keeps idle connections for 60 seconds.
- Screens read through functions with `"use cache: private"` (`src/lib/auth.ts`,
  `src/lib/finance/data.ts`). In production Next.js never stores these results
  on the server; the user's browser keeps the screen for 60 seconds.
- Finance writes call `updateTag(FINANCE_TAG)`, which clears the browser's copy.
  Failed reads are not kept. Server Actions always check the role again.
- Links load a screen's data when the user points at them (`NavLink`).
- Lists draw 50 rows at a time; forms are downloaded when needed.

Rejected: a shared server cache (`"use cache"`), because it would have to
bypass row level security or be keyed per user.

## Consequences

- A screen visited in the last minute opens at once, and independent reads run together.
- A change made by someone else can take up to a minute to appear.
- Clicking before the early load has finished runs its queries twice.
- `next dev` does keep private results in memory, so a change made outside the
  app can show one visit late there.
- `undici` is a new dependency. It stays on version 7, which supports every Node 22.
