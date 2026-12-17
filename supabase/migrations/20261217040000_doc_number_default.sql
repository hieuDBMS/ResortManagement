-- Document numbers (HD-, PT-, PC-) are assigned by the assign_doc_number()
-- trigger when number is null or ''. A default of '' lets clients leave the
-- column out of an insert, so the generated types mark it optional.

alter table public.invoices alter column number set default '';
alter table public.incomes alter column number set default '';
alter table public.expenses alter column number set default '';
