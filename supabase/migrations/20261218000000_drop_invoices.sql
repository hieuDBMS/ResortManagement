-- Removes the invoices feature (FR-M04): tables, columns, functions and types.
--
-- Nothing here uses CASCADE, so the migration fails, and changes nothing, if
-- some other object still depends on invoices. It also refuses to run while
-- an invoice exists or an income is linked to one. Incomes, expenses, the
-- audit log and the reporting views are kept as they are.

do $$
begin
  if exists (select 1 from public.invoices)
     or exists (select 1 from public.invoice_lines)
     or exists (select 1 from public.incomes where invoice_id is not null) then
    raise exception 'Invoices still hold data; nothing was dropped.';
  end if;
end;
$$;

-- Incomes no longer point to an invoice.
drop trigger incomes_guard_invoice on public.incomes;
drop trigger incomes_sync_invoice on public.incomes;
drop function public.guard_income_invoice();
drop function public.incomes_sync_invoice();
drop function public.refresh_invoice_paid(uuid);
alter table public.incomes drop column invoice_id;

-- The tables take their own triggers, policies and indexes with them.
drop function public.save_invoice(jsonb, jsonb);
drop table public.invoice_lines;
drop table public.invoices;
drop function public.guard_invoice_void();
drop function public.invoice_computed_columns();
drop type public.invoice_line_kind;
drop type public.invoice_status;
