-- The items bought with an expense, each with its price (FR-E06, ADR 0006).
--
-- They are stored on the expense itself, so that an expense and its items are
-- always saved, audited and deleted together:
--   [{"name": "Mực", "quantity": 2, "unit": "con", "unit_price": 20000}]
-- A discount is an item with a negative price. An empty list means that only
-- the total is known (salaries, electricity, records made before this change).

create function public.expense_items_valid(p_items jsonb, p_amount bigint)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_item jsonb;
  v_total numeric := 0;
begin
  if jsonb_typeof(p_items) is distinct from 'array' then
    return false;
  end if;
  if jsonb_array_length(p_items) = 0 then
    return true;
  end if;
  for v_item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_item) <> 'object'
      or jsonb_typeof(v_item -> 'name') is distinct from 'string'
      or length(trim(v_item ->> 'name')) = 0
      or jsonb_typeof(v_item -> 'unit') is distinct from 'string'
      or jsonb_typeof(v_item -> 'quantity') is distinct from 'number'
      or jsonb_typeof(v_item -> 'unit_price') is distinct from 'number'
      or (v_item ->> 'quantity')::numeric <= 0
    then
      return false;
    end if;
    v_total := v_total
      + round((v_item ->> 'quantity')::numeric * (v_item ->> 'unit_price')::numeric);
  end loop;
  return v_total = p_amount;
end;
$$;

alter table public.expenses
  add column items jsonb not null default '[]'::jsonb,
  add constraint expenses_items_match_amount
    check (public.expense_items_valid(items, amount));

comment on column public.expenses.items is
  'Items bought: [{name, quantity, unit, unit_price}]; empty, or adds up to amount.';
