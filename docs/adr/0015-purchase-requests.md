# 0015. Purchase requests and reading product links

- Status: accepted
- Date: 2026-12-21
- Builds on: [ADR 0006](0006-expense-items-as-json.md),
  [ADR 0010](0010-slow-network-and-safe-resave.md)

## Context

Staff want to propose what to buy, and the manager wants to approve it with one
button (FR-P01 to FR-P06). What staff have is a few product links, a list in a
message or an Excel sheet; typing it all again is why such forms are not used.

Opening an address that somebody pasted, from our server, is a known risk
(server-side request forgery): the address can point at an internal service.
Shops also differ: some describe the product in the page, others send a server
an empty page.

## Decision

- **One table.** `purchase_requests` keeps its items as JSON, as expenses do
  (ADR 0006): they are always read and written together. A trigger works out the total;
  what the app sends for it is ignored. An unknown price is `null`, never 0.
- **Saved is sent.** There is no draft in the database. What is being typed stays in the
  browser tab until it is sent, and is cleared at sign-out.
- **The database keeps the rules.** Row level security lets staff add and
  change their own requests. The trigger lets only a manager decide, locks an approved
  request, and sends a changed one back to `pending`.
- **Approve what you see.** Every update raises `version`, and a decision or an edit
  names the version on the screen. If the request changed meanwhile, nothing is saved
  and the screen says so.
- **One tap to approve, a reason to reject.** "Bỏ duyệt" undoes an approval, so it needs
  no confirmation. A manager may approve their own request: in a small resort the
  boss also writes them.
- **Approval is about buying, not paying.** Expenses still need no approval (FR-E04
  stays removed), and approving writes no expense and no stock document.
- **Pasted text is read by fixed rules in the browser**, not by a model: instant,
  free, and the same answer every time. A link joins the name on the line before only
  when its address fits that name; a line too many is seen, a wrong link is approved.
- **Links are read by the server** (`/purchasing/links`, signed-in staff, five per
  call): JSON-LD, then preview tags, then the words in the address. It only fills fields
  that are empty.
- **Guards on that read:** http(s) on the usual ports, no addresses given as numbers, every
  DNS answer must be public and is checked at the moment of connecting, each redirect
  is checked again, 5 redirects, 3 MB and 9 seconds at most, no cookies. Only the name, price
  and picture address go back to the browser, never the page.
- **An honest client name.** We do not pretend to be a browser to get past a shop's
  protection.

## Consequences

- Shopee and shops like it give only the name in the address: the person types the
  price. Reading more would need their partner API or a headless browser.
- A shop can change its page and lose its price here. The person checks every line before
  sending, and the request shows the link next to the price.
- Pictures come straight from the shop, without a referrer. When the shop removes one, the
  box shows an icon.
- Turning an approved request into an expense or a goods receipt can be added later;
  the items already have the same shape.
