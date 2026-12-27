# 0025. A fish weighing book that lives on the phone first

- Status: accepted
- Date: 2026-12-25
- Builds on: [ADR 0003](0003-manual-finance-records.md), [ADR 0009](0009-fresh-and-offline-safe-screens.md),
  [ADR 0010](0010-slow-network-and-safe-resave.md), [ADR 0013](0013-fit-the-free-plans.md)

## Context

When a trader buys the fish of a pond, hundreds of baskets are weighed one after another at night, one every
few seconds, and poured into numbered boxes on the truck. The trader writes the same weights in a book. At the
end both books must agree, because every kilo is money.

The owner's earlier app had three weak spots:

- The number of the box went up only when somebody tapped for it. Forgotten once, half a night stood in one box.
- Each day was one document that every phone wrote as a whole.
- It needed a network, and the ponds hardly have one.

The rules of this console fit such a night badly. A form waits for the server, a save is never sent again by
itself (ADR 0009, 0010), and no screen opens without a network.

## Decision

- **The phone writes first.** A basket is kept in `localStorage`, as an item of its own, before the screen says
  that it is recorded. Sending is a matter for later: after 2 to 30 seconds again and again, when the network
  comes back, and from any other screen of the console (`FishOutbox`). The badge says how much is still waiting.
- **Sending again by itself is safe here**, unlike for money forms, because nothing depends on the answer. The
  phone chooses every id. A basket is sent as a whole with the time of its last change, and the later version
  wins in whatever order they arrive. Lots and boxes are sent as the fields that changed. The same request
  twice, or an old one after a new one, gives the same book.
- **One function for writing and reading**: `sync_fish_lot()` takes the changes of a phone and answers with
  what changed since its last call. The open screen calls it every 10 seconds, so two phones can weigh the same
  lot. No Realtime connection is needed, and an evening costs a few thousand small calls that go straight to
  Supabase and not through Vercel.
- **The number of a box is not stored.** It is its place among the boxes that have baskets. That is why it goes
  up and down by itself: an emptied box is no longer counted, and those behind it move up. Boxes only keep
  their order.
- **Where the next basket goes** is worked out as well. A box that is full by the rule of the lot is followed by
  the next one. Undo leads back into the box that the basket came from. A phone that opens the lot again goes
  on where the lot really is, unless somebody chose a box on it. The basket that fills a box stays in it, as on
  the truck. A box is full after 25 baskets, the table of 5 by 5 in the trader's book: on the first real night
  every box ended there, and not at the 500 kg that the older weighings had suggested.
- **The weighing page opens without a network.** It is a page of its own (`/fish/weigh`) outside the console's
  layout and without any figures in its HTML. The page itself puts its HTML and files into a cache, and the
  service worker opens that copy when the network fails or takes more than 4 seconds. Its files are taken from
  the cache first: their names change with every release, and the server no longer has the old ones. Everything
  else still comes from the server.
- **Locked by "Chốt đợt"**, checked in the database. A phone that sends baskets for a closed lot is refused and
  asks its user: open the lot again, or drop them. Rows that had arrived before are no reason to refuse.
- **The book is not money.** "Ghi khoản thu" opens the income form with the kilos and prices as items and saves
  it under the id of the lot. A trigger ties the two, and the primary key makes a second income impossible. An
  income that somebody wrote down by hand has another id, so the lot looks for one of about the same sum around
  that day and offers to tie it before it offers a new one.

Rejected:

- **A Server Action per basket**: they run one by one, wait for each other on a weak signal, and use the CPU time
  of the free plan.
- **Storing the number in the box**, or counting up a counter: every correction would have to renumber the
  others, and two phones would give the same number twice.
- **One document per lot**, as before: two phones overwrite each other, and one basket sends the whole night.
- **IndexedDB**: a night is a few hundred short rows. `localStorage` writes before the next line runs, so a page
  that is closed at that moment has lost nothing.
- **Conflict-free data types from a library**: one row per basket and "the later change wins" are enough.

## Consequences

- What is on a phone that breaks before it had a signal is lost. The badge shows it, and signing out keeps
  unsent rows for the next sign-in.
- The phone's clock decides which of two changes to one basket is the later one. A change is always dated after
  the version that it replaces, so a wrong clock does not lose it.
- Another screen that should work without a network needs the same care: ids from the phone, versions, and a
  page without figures. Money forms stay as they are.
- `sw.js` now keeps a page. Change `SHELL` there and in `shell.ts` when the way of keeping it changes.
- Closed lots and prices are refused by the database, so an old copy of the page cannot change them.
