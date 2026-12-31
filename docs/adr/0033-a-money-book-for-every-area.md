# 0033. A money book for every area

- Status: accepted
- Date: 2026-12-31

## Context

ADR 0029 gave the fish a money book of their own and left the rest in one: restaurant, rooms, garden, shrimp
ponds, chickens and ducks. The overview then compared these as departments and added them up as "Resort"
(FR-D16). The manager asked for the opposite: the restaurant, the ponds, the crops and the poultry are four
businesses, each with its own income, spending and result, and no figure puts them together any more (FR-F29).

About forty expenses of the farm were already among those of the resort, all of them paid by the boss (FR-F30).

## Decision

1. **Four books instead of two.** The enum `finance_book` gets `garden` (garden and fields) and `poultry`
   (chickens and ducks); `fish` becomes the ponds as a whole, shrimp and fish together, because the people
   there call them one area. `resort` keeps the restaurant and the rooms: they share the funds, the staff and
   the stock, and an invoice often has both.
2. **What ADR 0029 decided holds for each of them**: the book is a property of the source or kind, the
   database refuses a record between two books, a farm area has no funds, and every read names its book.
3. **The migration moves what was already recorded**, and nothing about it but its kind. It joins by the names
   of the four departments, so that it does the same on every database, and stops as a whole if one of
   their expenses was paid from a fund of the resort: moving that one would change a balance.
   An adding of new values to an enum cannot be used in the transaction that makes them, so there are two files.
4. **One kind for a day of a hand-kept book**: "Chi hằng ngày". Such a day lists seeds, petrol and food together
   and is one expense (FR-E08); a finer kind would be a guess. The other kinds are there for expenses that are
   written down one by one.
5. **The overview has four tiles side by side**, one for each area with its result, and one switch of day, week
   or month. A tile opens its area below. There is no total of the four, also not in words.
6. **What the boss pays back is told apart as well**: a month of an area is one line and one tap (`OwedMonth`
   has its book). The two accounts "Sếp trả cuối tháng" and "Sếp đã trả" stay without a book, as before.
7. **The farm areas share the finance screens** under `/fish/money`, `/garden` and `/poultry`. `BookBar` leads
   from the report or list of one area to the same of another, for the same period.

Rejected:

- **Keeping one book and hiding the sum**: every total, chart and file would have to remember not to add up.
- **A book for chickens and one for ducks, or one for shrimp and one for fish**: they share food, people and
  costs. Chickens and ducks stay two departments of one book, so their results can still be compared.
- **A new table for areas**: an area is a book, and what differs between them is code (`books.ts`), not data.

## Consequences

- The spending of the resort in the past goes down by what the farm spent, and its result goes up by as much.
  No fund changes, because the boss pays for the farm.
- A new area needs a value of the enum, its sources, kinds and departments, one entry in `books.ts` and a
  folder of routes.
- The stock and the purchase requests stay shared: a goods issue or a request may name a department of any area.
- A source of the farm that already had incomes would stay with the resort; there was none.
- The same day the manager asked for the garden and the rice fields apart: `garden` is the garden alone ("Vườn")
  and `field` the fields ("Ruộng"). Everything recorded stayed with the garden, because one day of its hand-kept book
  lists things for both and only people can tell them apart. "Bán lúa" had no income yet and moved. The overview has
  five tiles: on a phone the restaurant above the four of the farm. Where this record says four, it is five now.
- Later that day the manager asked for the restaurant and the rooms as one item, "Resort". The book had both already, but
  the overview, the paper and Excel gave each department of it a profit or loss. That was wrong in practice: nearly
  every cost is written down for the restaurant, so the rooms looked like pure profit. The resort now has one result,
  divided by source and kind of expense (`divided: "items"` in `books.ts`). Departments stay on every expense, stock
  document and purchase request as a detail, and nothing in the database changed. Merging the rows of `departments` was
  rejected: it could not be undone, and a goods issue or a request of the rooms still needs to say so.
- Line 5 of ADR 0029 (one line for the fish on the overview) and its last three consequences no longer hold.
