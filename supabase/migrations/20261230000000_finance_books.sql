-- Two money books: the resort's and the one of the fish ponds (FR-F29, ADR 0029).
--
-- The fish are a business of their own: what they bring in and cost must never be in the
-- figures of the rooms and the restaurant. A record belongs to the book of its source or kind,
-- and its money can only go into, or come out of, a fund of the same book. So the two never
-- mix, whatever the app sends. What the boss pays back is of no book: it is one debt.

create type public.finance_book as enum ('resort', 'fish');

alter table public.income_categories
  add column book public.finance_book not null default 'resort',
  drop constraint income_categories_name_key,
  add constraint income_categories_book_name_key unique (book, name);
alter table public.expense_categories
  add column book public.finance_book not null default 'resort',
  drop constraint expense_categories_name_key,
  add constraint expense_categories_book_name_key unique (book, name);
alter table public.money_accounts
  add column book public.finance_book default 'resort';
alter table public.departments
  add column book public.finance_book not null default 'resort';

comment on column public.income_categories.book is
  'The money book that its incomes are in. Never changes.';
comment on column public.expense_categories.book is
  'The money book that its expenses are in. Never changes.';
comment on column public.money_accounts.book is
  'The money book whose records may use it; null for what the boss pays back. Never changes.';

-- ---------------------------------------------------------------- The book of the fish

-- A source of fish that was added before and has no income yet moves over. One with incomes
-- stays: their money lies in a fund of the resort.
update public.income_categories c
   set book = 'fish'
 where c.name ~ '^Bán cá( |$)'
   and not exists (select 1 from public.incomes i where i.category_id = c.id);
insert into public.income_categories (name, book, sort_order)
select 'Bán cá', 'fish', 1
 where not exists (select 1 from public.income_categories where book = 'fish' and is_active)
on conflict do nothing;

insert into public.expense_categories (name, book, sort_order) values
  ('Cá giống', 'fish', 1), ('Thức ăn cá', 'fish', 2), ('Thuốc, xử lý nước', 'fish', 3),
  ('Điện, xăng dầu', 'fish', 4), ('Công nuôi, kéo cá', 'fish', 5),
  ('Sửa ao, lưới, thiết bị', 'fish', 6), ('Vận chuyển', 'fish', 7), ('Khác', 'fish', 8);

-- Only the restaurant has funds (FR-F30). The fish are written down: what they sold, and what
-- was paid out of that. It is no fund, and no screen shows a balance of it.
insert into public.money_accounts (name, kind, book, sort_order) values
  ('Tiền bán cá', 'clearing', 'fish', 6);

-- The boss pays back what any department spent, whichever book it is written in.
insert into public.money_accounts (name, kind, book, sort_order) values
  ('Sếp trả cuối tháng', 'clearing', null, 90),
  ('Sếp đã trả', 'clearing', null, 91)
on conflict (name) do update set book = null;

-- An expense always has a department; those of the fish have this one.
insert into public.departments (code, name, book) values ('FISH', 'Ao cá', 'fish');

-- ---------------------------------------------------------------- What keeps the books apart

-- Nothing is said about a null: what the boss pays back is of no book, and a row that does not
-- exist is left to the foreign keys, which say so themselves.
create function public.guard_record_book()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_book public.finance_book;
  v_fund public.finance_book;
  v_department public.finance_book;
begin
  select book into v_fund from public.money_accounts where id = new.account_id;
  if tg_table_name = 'incomes' then
    select book into v_book from public.income_categories where id = new.category_id;
  else
    select book into v_book from public.expense_categories where id = new.category_id;
    select book into v_department from public.departments where id = new.department_id;
  end if;
  if v_fund <> v_book then
    raise exception 'Thu chi cá và thu chi nhà hàng, khu nghỉ là hai sổ riêng. Hãy chọn nơi tiền vào, ra của cùng sổ.';
  end if;
  if v_department <> v_book then
    raise exception 'Thu chi cá và thu chi nhà hàng, khu nghỉ là hai sổ riêng. Hãy chọn bộ phận cùng sổ với khoản này.';
  end if;
  return new;
end;
$$;

create trigger incomes_book
  before insert or update of category_id, account_id on public.incomes
  for each row execute function public.guard_record_book();
create trigger expenses_book
  before insert or update of category_id, account_id, department_id on public.expenses
  for each row execute function public.guard_record_book();

-- Moving a source or a fund would take its older records along, or leave them between the books.
create function public.guard_catalog_book()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Không chuyển "%" sang sổ khác được. Hãy tạo mục mới ở sổ kia.', old.name;
end;
$$;

create trigger income_categories_book before update of book on public.income_categories
  for each row when (old.book <> new.book) execute function public.guard_catalog_book();
create trigger expense_categories_book before update of book on public.expense_categories
  for each row when (old.book <> new.book) execute function public.guard_catalog_book();
create trigger money_accounts_book before update of book on public.money_accounts
  for each row when (old.book is distinct from new.book) execute function public.guard_catalog_book();
create trigger departments_book before update of book on public.departments
  for each row when (old.book <> new.book) execute function public.guard_catalog_book();

-- ---------------------------------------------------------------- What the reports read

-- As before, with the book as the last column.
create or replace view public.finance_entries
with (security_invoker = true) as
select i.id,
       'income'::text as kind,
       i.number,
       i.income_date as entry_date,
       i.amount,
       c.name as category,
       null::text as department,
       pm.name as payment_method,
       i.account_id,
       a.name as account,
       i.description,
       c.book
  from public.incomes i
  join public.income_categories c on c.id = i.category_id
  join public.payment_methods pm on pm.id = i.payment_method_id
  join public.money_accounts a on a.id = i.account_id
 where i.voided_at is null
union all
select e.id,
       'expense'::text,
       e.number,
       e.expense_date,
       e.amount,
       c.name,
       d.name,
       pm.name,
       e.account_id,
       a.name,
       e.description,
       c.book
  from public.expenses e
  join public.expense_categories c on c.id = e.category_id
  join public.departments d on d.id = e.department_id
  join public.money_accounts a on a.id = e.account_id
  left join public.payment_methods pm on pm.id = e.payment_method_id
 where e.status = 'paid';

create or replace view public.money_account_balances
with (security_invoker = true) as
select a.id,
       a.name,
       a.kind,
       a.bank_name,
       a.account_no,
       a.opening_balance,
       a.is_active,
       a.sort_order,
       coalesce(sum(f.amount) filter (where f.kind = 'income'), 0)::bigint as total_in,
       coalesce(sum(f.amount) filter (where f.kind = 'expense'), 0)::bigint as total_out,
       (a.opening_balance
         + coalesce(sum(f.amount) filter (where f.kind = 'income'), 0)
         - coalesce(sum(f.amount) filter (where f.kind = 'expense'), 0))::bigint as balance,
       a.book
  from public.money_accounts a
  left join public.finance_entries f on f.account_id = a.id
 group by a.id;

-- The default is for the app as it was before this change, until the new one is live.
drop function public.sold_item_totals(date, date);
create function public.sold_item_totals(
  p_from date, p_to date, p_book public.finance_book default 'resort'
)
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
     and c.book = p_book
     -- A name is a dish in one line and a discount in another only by mistake: kept apart.
   group by 1, 2, 3, (l.item ->> 'unit_price')::numeric < 0
$$;

revoke execute on function public.sold_item_totals(date, date, public.finance_book)
  from public, anon;
grant execute on function public.sold_item_totals(date, date, public.finance_book)
  to authenticated;
