-- A money book for every area (FR-F29, ADR 0033).
--
-- The restaurant and the rooms, the ponds (shrimp and fish), the garden and fields, and the
-- chickens and ducks each have their own incomes, expenses and result. What the last three
-- spent until now was written among the expenses of the resort: it moves to its own book.
-- Only the book changes, never a day, an amount, what was bought or who pays it.

-- Their expenses are paid back by the boss (FR-F30). One that a fund of the resort paid could
-- not leave its book without changing the balance: then nothing is moved at all.
do $$
begin
  if exists (
    select 1
      from public.expenses e
      join public.departments d on d.id = e.department_id
      join public.money_accounts a on a.id = e.account_id
     where d.name in ('Ao tôm', 'Vườn', 'Nuôi gà', 'Nuôi vịt') and a.book is not null
  ) then
    raise exception 'Có khoản chi của vườn, ao tôm hoặc gà vịt trả từ quỹ nhà hàng. Hãy đổi quỹ các khoản đó trước.';
  end if;
end;
$$;

-- ---------------------------------------------------------------- Departments

alter table public.departments disable trigger departments_book;
update public.departments d set book = v.book::public.finance_book
  from (values ('Ao tôm', 'fish'), ('Vườn', 'garden'),
               ('Nuôi gà', 'poultry'), ('Nuôi vịt', 'poultry')) as v (name, book)
 where d.name = v.name;
alter table public.departments enable trigger departments_book;

insert into public.departments (code, name, book)
select v.code, v.name, 'poultry'
  from (values ('CHICKEN', 'Nuôi gà'), ('DUCK', 'Nuôi vịt')) as v (code, name)
 where not exists (select 1 from public.departments d where d.name = v.name);

-- "Ao tôm" is what the people there call the whole area. "Ao cá" was added for the book of the
-- fish and nobody ever used it.
delete from public.departments d
 where d.code = 'FISH'
   and not exists (select 1 from public.expenses e where e.department_id = d.id)
   and not exists (select 1 from public.employees e where e.department_id = d.id)
   and not exists (select 1 from public.purchase_requests r where r.department_id = d.id)
   and not exists (select 1 from public.stock_documents s where s.department_id = d.id);
update public.departments set is_active = false where code = 'FISH';

-- ---------------------------------------------------------------- Kinds of expenses

update public.expense_categories c set name = v.new_name
  from (values ('Cá giống', 'Tôm, cá giống'), ('Thức ăn cá', 'Thức ăn tôm, cá'),
               ('Công nuôi, kéo cá', 'Công nuôi, kéo lưới')) as v (old_name, new_name)
 where c.book = 'fish' and c.name = v.old_name
   and not exists (select 1 from public.expenses e where e.category_id = c.id);

-- "Chi hằng ngày": a day in the books that these areas keep by hand lists everything that was
-- bought, seeds and petrol together (FR-E08). It is one expense and has one kind.
insert into public.expense_categories (name, book, sort_order) values
  ('Chi hằng ngày', 'fish', 0), ('Lương & bảo hiểm', 'fish', 7),
  ('Chi hằng ngày', 'garden', 0), ('Giống cây, hạt giống', 'garden', 1),
  ('Phân bón', 'garden', 2), ('Thuốc bảo vệ thực vật', 'garden', 3),
  ('Công làm vườn', 'garden', 4), ('Điện, nước, xăng dầu', 'garden', 5),
  ('Dụng cụ, sửa chữa', 'garden', 6), ('Vận chuyển', 'garden', 7),
  ('Lương & bảo hiểm', 'garden', 8), ('Khác', 'garden', 9),
  ('Chi hằng ngày', 'poultry', 0), ('Con giống', 'poultry', 1),
  ('Thức ăn chăn nuôi', 'poultry', 2), ('Thuốc thú y', 'poultry', 3),
  ('Công chăn nuôi', 'poultry', 4), ('Chuồng trại, dụng cụ', 'poultry', 5),
  ('Điện, nước, xăng dầu', 'poultry', 6), ('Vận chuyển', 'poultry', 7),
  ('Lương & bảo hiểm', 'poultry', 8), ('Khác', 'poultry', 9)
on conflict do nothing;

-- ---------------------------------------------------------------- What they spent so far

-- The guards know a signed-in manager only, and this changes nothing that they watch over.
-- The entry in the audit log is written as for any other change. A kind that the new book has
-- too ("Lương & bảo hiểm", "Khác") stays; the rest are days with a bit of everything.
alter table public.expenses disable trigger expenses_guard;
alter table public.expenses disable trigger expenses_book;
update public.expenses e
   set category_id = coalesce(
     (select c.id from public.expense_categories c where c.book = d.book and c.name = k.name),
     (select c.id from public.expense_categories c
       where c.book = d.book and c.name = 'Chi hằng ngày')
   )
  from public.departments d, public.expense_categories k
 where d.id = e.department_id and k.id = e.category_id and k.book <> d.book;
alter table public.expenses enable trigger expenses_guard;
alter table public.expenses enable trigger expenses_book;

-- It held nothing but the expenses that have just moved.
update public.expense_categories c set is_active = false
 where c.book = 'resort' and c.name = 'Trồng trọt & chăn nuôi'
   and not exists (select 1 from public.expenses e where e.category_id = c.id);

-- ---------------------------------------------------------------- Sources of income

-- A source of the farm without an income yet moves to its area. One with incomes stays: their
-- money lies in a fund of the resort.
alter table public.income_categories disable trigger income_categories_book;
update public.income_categories c set book = v.book::public.finance_book
  from (values ('Bán tôm', 'fish'), ('Bán lúa', 'garden')) as v (name, book)
 where c.name = v.name and c.book = 'resort'
   and not exists (select 1 from public.incomes i where i.category_id = c.id);
alter table public.income_categories enable trigger income_categories_book;

insert into public.income_categories (name, book, sort_order) values
  ('Bán tôm', 'fish', 2),
  ('Bán lúa', 'garden', 1), ('Bán rau, trái cây', 'garden', 2),
  ('Bán gà', 'poultry', 1), ('Bán vịt', 'poultry', 2),
  ('Bán trứng gà', 'poultry', 3), ('Bán trứng vịt', 'poultry', 4)
on conflict do nothing;

-- As for the ponds: no funds, only one row that stands for the money of what was sold. No
-- screen shows a balance of it (FR-F30).
update public.money_accounts set name = 'Tiền bán tôm, cá'
 where name = 'Tiền bán cá' and book = 'fish';
insert into public.money_accounts (name, kind, book, sort_order) values
  ('Tiền bán nông sản', 'clearing', 'garden', 7),
  ('Tiền bán gà, vịt', 'clearing', 'poultry', 8);

-- ---------------------------------------------------------------- What keeps the books apart

comment on type public.finance_book is
  'resort: restaurant and rooms; fish: ponds with shrimp and fish; garden: garden and fields; poultry: chickens and ducks';

-- As before; only the words are of four books now.
create or replace function public.guard_record_book()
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
    raise exception 'Mỗi khu vực có sổ thu chi riêng. Hãy chọn nơi tiền vào, ra của cùng sổ.';
  end if;
  if v_department <> v_book then
    raise exception 'Mỗi khu vực có sổ thu chi riêng. Hãy chọn bộ phận cùng sổ với khoản này.';
  end if;
  return new;
end;
$$;
