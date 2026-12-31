-- The rice fields get a money book of their own (FR-F29, ADR 0033): "Ruộng", beside "Vườn".
--
-- Alone in its file: a value of an enum cannot be used in the transaction that adds it.

alter type public.finance_book add value if not exists 'field' after 'garden';
