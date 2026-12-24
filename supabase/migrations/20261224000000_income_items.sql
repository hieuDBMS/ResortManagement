-- What was sold with an income, each with its price (FR-F25, ADR 0024): the dishes of a
-- bill, the nights of a room, the kilos of shrimp.
--
-- Stored as the items of an expense are (ADR 0006), on the income itself:
--   [{"name": "Nước suối", "quantity": 3, "unit": "chai", "unit_price": 15000}]
-- A discount is an item with a negative price. An empty list means that only the total is
-- known; every income written before this change keeps that and is not touched.

alter table public.incomes
  add column items jsonb not null default '[]'::jsonb,
  add constraint incomes_items_match_amount
    check (public.expense_items_valid(items, amount));

comment on column public.incomes.items is
  'Items sold: [{name, quantity, unit, unit_price}]; empty, or adds up to amount.';

-- What was sold from one day to another, added up by source, name and unit, as written.
-- A year holds tens of thousands of dishes: the report asks for the sums, not for them.
-- It runs with the rights of the caller, so only those who may read incomes get rows.
create function public.sold_item_totals(p_from date, p_to date)
returns table (
  source text, name text, unit text,
  quantity numeric, amount bigint, times bigint
)
language sql
stable
set search_path = ''
as $$
  select c.name,
         trim(l.item ->> 'name'),
         trim(l.item ->> 'unit'),
         sum((l.item ->> 'quantity')::numeric),
         sum(round((l.item ->> 'quantity')::numeric * (l.item ->> 'unit_price')::numeric))::bigint,
         count(*)
    from public.incomes i
    join public.income_categories c on c.id = i.category_id
   cross join lateral jsonb_array_elements(i.items) as l (item)
   where i.income_date between p_from and p_to
     and i.voided_at is null
     -- A name is a dish in one line and a discount in another only by mistake: kept apart.
   group by 1, 2, 3, (l.item ->> 'unit_price')::numeric < 0
$$;

revoke execute on function public.sold_item_totals(date, date) from public, anon;
grant execute on function public.sold_item_totals(date, date) to authenticated;
