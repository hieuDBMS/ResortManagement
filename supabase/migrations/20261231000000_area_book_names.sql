-- Two more money books (FR-F29, ADR 0033): the garden and fields, and the chickens and ducks.
--
-- Alone in its file: a value of an enum cannot be used in the transaction that adds it. The
-- book 'fish' is the one of the ponds: shrimp and fish are raised in one area.

alter type public.finance_book add value if not exists 'garden';
alter type public.finance_book add value if not exists 'poultry';
