# 0021. QR menu orders in the same app

- Status: accepted
- Date: 2026-12-22
- Builds on: [ADR 0012](0012-exchange-rates-and-no-message-broker.md),
  [ADR 0013](0013-fit-the-free-plans.md), [ADR 0018](0018-holiday-themes.md)

## Context

Guests, most of them from abroad, should order from a QR code at a table or in a room, in their
own language, with prices in their currency, and the kitchen should get a printed ticket
(FR-Q01–Q14). 100–150 people may order at once. The app runs on the free plans of Vercel and
Supabase (NFR-12). FR-M04 keeps guests, services and invoices out of the console.

## Decision

- **One repository and one Supabase project.** The guest page is a separate route, `/m/<code>`,
  outside the console layout and the proxy, so it loads none of the console's code or session.
  A second app would double the deployments and the free-plan limits for no speed.
- **Orders only.** An order copies dish names and prices from the menu when it is placed and is
  never income, payment or stock, so FR-M04 holds.
- **The code is the place.** Each table or room has a random 32-character code; a guest has no
  account. Everything a guest may do goes through `SECURITY DEFINER` functions granted to `anon`:
  `menu_place()`, `place_menu_order()` (checks the code, open ordering, lines, prices from the
  database, at most 60 orders per code in 10 minutes, a `request_id` so a resend counts once)
  and `menu_order_status()` (only that code's orders of the last day).
- **Everybody orders on their own phone.** Each phone has its own cart and orders; a name is
  optional and printed. Nobody waits for a shared cart, and concurrent orders are plain inserts,
  numbered per day under an advisory lock.
- **One shared copy of the menu.** The menu and the place are read with the publishable key in
  `"use cache"` (`MENU_TAG`), so 150 guests cost about one read a few minutes. Rates come from
  the existing shared copy (ADR 0012), asked again every 5 minutes by an open menu.
- **Pictures in three sizes**, cut in the browser to 4:3 WebP and kept a year in the CDN: the
  list loads 400 px, an open dish 800–1600 px, to stay within the Storage egress.
- **Twenty languages, left to right only.** Arabic and Hebrew would need the page mirrored. The
  restaurant's first menu was translated once and loaded by a migration (FR-Q14).
- **Translations by Gemini on saving**, not on reading: one call per dish edit, and the manager
  can correct them. A guest note is translated when the kitchen opens it.
- **The kitchen follows Realtime** on `menu_orders` (a poll as a fallback), and prints from the
  browser with Web Bluetooth and ESC/POS. `claim_menu_order()` lets only one device print an order.
  A picture of the ticket prints every alphabet; a text mode is faster but without Vietnamese marks.
- **The kitchen hands Realtime its token before it joins**, and again when it is renewed: a
  channel joined before the session is read counts as a stranger, and Realtime then sends
  every order as "401 Unauthorized". It also asks for the orders every 20 seconds, every
  4 seconds while the channel is down.
- **"Subscribed" is not live yet.** Realtime answers a join up to some seconds before it follows the table, above
  all after nobody was connected for ten minutes, and never sends what came in between: an order sent
  three seconds after the screen was opened stayed away for two minutes. The screen waits for the message
  "Subscribed to PostgreSQL" (`system`), reads the orders again then, and opens a new channel when one is lost.
- **The guest's language and money are kept in a cookie** as well as on the phone, so that
  the page comes from the server already in them.
- **No kitchen role.** A kitchen device signs in as a receptionist or a manager
  (`can_handle_orders()`).

Rejected:

- **A print server or a cloud printing service**: a computer that must stay on, or a paid plan.
- **A native app**: guests would have to install it; the kitchen needs only Chrome.
- **Translating with every view**: many calls for the same words.

## Consequences

- Web Bluetooth works in Chrome and Edge on Android, Windows and macOS, not on an iPhone, and only
  with BLE printers. Elsewhere the ticket prints through the browser's print dialog.
- A printed QR code works until a manager gives the place a new code.
- `NEXT_PUBLIC_SITE_URL` must be the public address, or printed codes lead to the wrong site.
- Without `GEMINI_API_KEY`, dishes are shown in the languages the manager typed, else in Vietnamese.
