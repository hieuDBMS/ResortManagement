# 0009. Screens that stay current and survive a lost network

- Status: accepted
- Date: 2026-12-18
- Builds on: [ADR 0007](0007-private-cache-and-keep-alive.md),
  [ADR 0008](0008-fewer-and-hedged-supabase-reads.md)

## Context

After ADR 0007 and 0008 screens open fast, but an open screen had gaps:

- A tab left open kept showing old figures until the user changed screen.
- If the network failed during a save, the error page replaced the
  screen and everything typed was lost. The same happened when opening a form
  whose code had not been downloaded yet.
- A part that could not read its data had no way to try again.
- The previous / next arrows showed no sign that a click had worked.

## Decision

- `LiveStatus` (console header) calls `router.refresh()` when the user comes back
  to the tab after a minute or more, and when the network returns. Old figures stay on
  screen meanwhile. It waits while a form or dialog is open.
- Before such a refresh, `serverReachable()` asks for a static file. If the
  request of `router.refresh()` fails, Next.js reloads the whole page, which
  would turn a readable screen into the browser's error page.
- `useSubmit` catches a failed save, keeps the form and says that the record may
  have been saved. It does not send the save again.
- `usePart` (first `usePreload`) downloads the income and expense forms shortly after the list opens.
- `RetryButton` is part of every "could not read" message; `ErrorPanel` also
  tries again when the network returns.
- Placeholders wait 120 ms before they fade in, so a fast screen does not flash.
- `eager` links do not load ahead when the browser is saving data.

Rejected:

- `experimental.useOffline` of Next.js: it sends Server Actions again after an
  outage. If only the answer was lost, an income would be saved twice.
- Polling or Supabase Realtime: more load and code than a few users need.

## Consequences

- Coming back to a tab costs the queries of that screen once.
- A tab that stays visible does not refresh by itself.
- If saves ever get an idempotency key, sending them again becomes safe and
  `experimental.useOffline` can be reconsidered.
