# 0012. Exchange rates from a shared copy, without Kafka or Redis

- Status: accepted
- Date: 2026-12-19
- Builds on: [ADR 0007](0007-private-cache-and-keep-alive.md),
  [ADR 0008](0008-fewer-and-hedged-supabase-reads.md),
  [ADR 0009](0009-fresh-and-offline-safe-screens.md)

## Context

Staff need to convert between VND and the guests' currencies with rates that
stay current (FR-F21). The owner also asked whether Kafka or more caching would
make the app smoother.

- Vietcombank publishes its price list as XML, free and without a key, with
  separate prices for buying notes, buying transfers and selling. It asks for at
  most one request every five minutes and calls the list "for reference only".
- It is not a supported API: it can change or refuse our server.
- The app runs as short-lived functions on Vercel. Memory is not shared between
  them, so plain `"use cache"` could ask the bank far more often.

## Decision

- `getExchangeRates()` (`src/lib/exchange/data.ts`) is cached with
  `"use cache: remote"` and `RATES_LIFE`: one copy for everybody, renewed after
  5 minutes, never served when older than 15.
- If Vietcombank does not answer within 4 seconds or sends something unexpected,
  the daily middle rate of ExchangeRate-API (`open.er-api.com`, free, no key,
  needs a link on screen) is used. The screen says so, because it is not a
  price at which a bank buys or sells.
- An open, visible screen asks our own route `/api/exchange-rates` every two
  minutes. The route is public and answered by the CDN (ADR 0013).
  Without an answer the screen keeps the last rates, and marks them as old after
  30 minutes.
- Rates are not stored in the database, and incomes stay in VND.

Rejected:

- **Kafka** (or another message broker): it carries many events between many
  services. This is one app with one database and a few users; a save is one
  insert that the user waits for. A broker would add a server to run and a delay
  before figures are right, and would not make any screen faster.
- **Our own Redis**: `"use cache: remote"` gives the shared copy without a second
  system to keep in step.
- **WebSocket or server-sent events**: the rates change every few minutes at
  most, and an open connection per screen does not suit short functions.
- **A paid real-time market feed**: guests are paid the bank's price, not the
  market's.

Reconsider a queue (Supabase Queues first, as it is PostgreSQL) when work has to
go on after the answer, such as sending many messages or syncing with
booking sites.

## Consequences

- A change at the bank appears within about 10 minutes on an open screen.
- On Vercel the remote cache has a monthly allowance, also on the free plan; one
  small entry every 5 minutes uses next to none of it.
- Vietcombank may refuse requests from Vercel. The screen then works with the
  middle rate; check the source shown after the first deployment.
- A future screen that records money in another currency must store the rate used
  with the record, not look it up again.
