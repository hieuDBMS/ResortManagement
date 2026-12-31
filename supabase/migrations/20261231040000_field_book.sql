-- What the money book of the rice fields starts with (FR-F29, ADR 0033).
--
-- The garden and the fields were one book, "Trồng trọt". The garden keeps that book with
-- everything written down in it so far: which of it was for the fields only people can tell.
-- Nothing here touches an income or an expense.

insert into public.departments (code, name, book)
select 'FIELD', 'Ruộng', 'field'
 where not exists (select 1 from public.departments where name = 'Ruộng');

insert into public.expense_categories (name, book, sort_order) values
  ('Chi hằng ngày', 'field', 0), ('Lúa giống', 'field', 1),
  ('Phân bón', 'field', 2), ('Thuốc bảo vệ thực vật', 'field', 3),
  ('Công làm ruộng', 'field', 4), ('Thuê máy cày, máy gặt', 'field', 5),
  ('Bơm nước, xăng dầu', 'field', 6), ('Dụng cụ, sửa chữa', 'field', 7),
  ('Vận chuyển', 'field', 8), ('Lương & bảo hiểm', 'field', 9), ('Khác', 'field', 10)
on conflict do nothing;

-- Rice is sold by the fields now. The source moves while it has no income; one with incomes
-- stays in the garden with them, and the fields get their own.
alter table public.income_categories disable trigger income_categories_book;
update public.income_categories c set book = 'field'
 where c.name = 'Bán lúa' and c.book = 'garden'
   and not exists (select 1 from public.incomes i where i.category_id = c.id);
alter table public.income_categories enable trigger income_categories_book;

insert into public.income_categories (name, book, sort_order) values ('Bán lúa', 'field', 1)
on conflict do nothing;

-- As for the other areas of the farm: no funds, only one row that stands for the money of what
-- was sold. No screen shows a balance of it (FR-F30).
insert into public.money_accounts (name, kind, book, sort_order) values
  ('Tiền bán lúa', 'clearing', 'field', 9);

comment on type public.finance_book is
  'resort: restaurant and rooms; fish: ponds with shrimp and fish; garden: garden; field: rice fields; poultry: chickens and ducks';
