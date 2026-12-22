# 0022. Each dish's own options, priced by the database

- Status: accepted
- Date: 2026-12-22
- Builds on: [ADR 0006](0006-expense-items-as-json.md),
  [ADR 0021](0021-qr-menu-orders.md)

## Context

The first guest menu offered the same six requests for every dish ("not spicy", "no onion",
"no ice", …), so a guest could ask for "no ice" on a pork dish and could not pick a size or an
extra. Guests also had no way to see again what they had ordered (FR-Q16, FR-Q17).

## Decision

- **Options live on the dish, as JSON** (`menu_items.options`), like the items of an expense
  (ADR 0006): a list of groups, each with a name in every language, `min` and `max` choices,
  and choices with a name and a price added in đồng (0 to 10 million). `is_menu_options()`
  checks the shape in a `check` constraint; `readOptions()` checks the same rules in the form.
  A dish is read with its options in one query, and the shared copy of the menu (ADR 0021)
  carries them with no extra read.
- **The phone sends ids, never names or prices.** A cart line holds `"<group>/<choice>"`
  strings. `place_menu_order()` calls `menu_line_choices()` for each line: every id must still be
  one of the dish's choices and every group must get between `min` and `max` of them, otherwise
  the hint is `options_changed` and the page shows the menu as it is now. The line keeps the
  choices as they were (`key`, `group_vi`, `name_vi`, `name`, `price`), its `price` is one plate
  with its choices, and the total is worked out from that.
- **A required single choice starts on its first choice**, which the manager makes the usual one
  (iced coffee). The list's + adds a dish at once only when nothing must be chosen; otherwise it
  opens the dish.
- **The old requests stay readable.** Orders and carts from before keep `options`; the database
  still accepts them, the kitchen and the ticket still print them, and the guest's page no
  longer offers them.
- **The restaurant's first menu got fitting groups by a migration**: spice level for dishes
  with chili, "no onion / no coriander" for cooked dishes, ice and sugar for juices and sodas,
  hot or iced for coffee, a glass of ice for a can of beer. All free; prices are the manager's.
- **The guest sees their orders from the database** (FR-Q17): `menu_order_status()` also returns
  the lines, total, note and cancel reason, still only for that QR code, the ids the phone keeps,
  and the last 24 hours. The phone shows its own copy at once and replaces it with the database's.

Rejected:

- **Tables for groups and choices**: three more tables, policies and joins on every read of the
  shared menu, for data that is always read and written with its dish.
- **Prices of choices from the phone**: a guest could change them.
- **Translating option names on every view**: they are translated with the dish on saving.

## Consequences

- A manager changing a dish's options while a guest has it in the cart: choices that are gone
  are dropped from the cart, a new required group is asked before sending, and an order sent in
  between is refused with `options_changed` and nothing is recorded.
- The kitchen and the ticket print one row per group in Vietnamese ("Độ cay: Ít cay") with what a
  choice added to the price.
- Renaming a group or choice drops its translations; Gemini makes them again on saving.
