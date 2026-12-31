# 0034. Fish farming: a log of events, figures worked out

- Status: accepted
- Date: 2026-12-31

## Context

The resort raises tilapia in ponds on acid sulphate soil. The people there keep a paper form, "Nhật ký nuôi", with
the preparation of the pond, a line a day (feed, medicine, water) and a summary. The manager asked for the way a
professional would follow a crop from the empty pond to the sale, so that the fish are many, large and of good
quality (FR-N01 to FR-N11).

What decides a crop there is the acid in the soil. It comes back with every heavy rain and every time the bottom
dries, and the right answer is a dose for this pond, not a rule in a book.

## Decision

1. **One table of events.** Whatever happens at a pond is a row of `fish_entries` with a kind: a meal, a reading,
   lime, dead fish, a sample, rain, a sale, a cost. The paper form has the same idea, a day has any number of them,
   and a new kind needs no new table. A check per kind says which columns it has.
2. **Nothing that follows from the log is stored.** Fish alive, their size, kilos in the pond, feed for today, FCR,
   cost, forecast and reminders are worked out in `src/lib/ponds` (pure functions with tests). A corrected entry
   puts everything after it right.
3. **`fish_crop_board()` adds up in the database** what a screen needs of a crop: totals by kind, the readings of
   the last months, samples, sales. A crop has thousands of rows; the list of ponds reads none of them.
4. **One growth number.** The cube root of the weight goes up by about the same every day. The last weighings give
   that number for this pond; until there are any, that of an ordinary pond is used, and the screen says so.
5. **Advice comes from fixed rules, not from a language model.** The good ranges are those of the resort's form;
   doses follow the extension service and the FAO ([fish-farming.md](../fish-farming.md)). A wrong dose kills a
   pond, so each rule has a test and a source, and the dose is written out for the area and depth of this pond.
   Rules know each other: no quicklime with fish in the pond, no lime while ammonia is high, less feed in bad water.
6. **A reminder ends when its work is in the log.** There is no list of jobs to tick off. After a treatment only a
   new reading can say more, so that is what is asked for, from the next day on.
7. **The log is not a second money book.** Its prices give the cost of a kilo of fish. The money that was really
   paid is an expense of the ponds (FR-F29), and a sale is a lot of "Sổ cân cá" (ADR 0025) that is tied to the crop,
   so kilos and money are entered once.
8. **Writes go through Server Actions**, over the version on screen, with the form's own id (ADR 0010). The pond has
   a network most of the time, unlike the truck at night, so this does not keep entries on the phone.

Rejected:

- **A table for each kind** (feedings, readings, samples ...): eleven forms, policies and lists for the same thing.
- **Storing the number of fish or kilos in the pond**: it would be wrong after the first late entry.
- **Writing an expense for every meal**: feed is bought by the sack and is in the book of the ponds already.
- **Asking a model what to do about a reading**: it would answer differently each time, with doses nobody checked.

## Consequences

- The forecast is an estimate and gets better with every weighing; the screens say so. Before the fish have half
  the size to sell at, no cost of a kilo and no result of a sale today is shown, because it would mislead.
- Feed is in two places: as cost in the crop, as an expense in the book. They may differ, and nothing compares them.
- Another species needs its own ranges, feed table and growth number; today all of them are those of tilapia.
- Without a network an entry cannot be saved; the form stays open with what was typed.
