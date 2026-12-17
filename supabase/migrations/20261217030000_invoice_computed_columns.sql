-- invoices.total and invoices.paid are computed, never typed in (FR-BL03, FR-BL04).
--
-- finance_core recomputes them when lines or incomes change, but an API
-- client with update rights on invoices could still write either column
-- directly (e.g. mark an invoice paid with no income behind it). This trigger
-- recomputes both on every write, so whatever a client sends is ignored:
--   * total = sum of the invoice's lines (0 for a new invoice: save_invoice
--     inserts the lines afterwards and then updates the invoice);
--   * paid  = sum of its non-cancelled incomes.
-- The invoices_paid_le_total check still rejects an overpayment, and a total
-- below what has been paid.

create function public.invoice_computed_columns()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.total := 0;
    new.paid := 0;
    return new;
  end if;

  select coalesce(sum(amount), 0)::bigint into new.total
    from public.invoice_lines
   where invoice_id = new.id;

  select coalesce(sum(amount), 0)::bigint into new.paid
    from public.incomes
   where invoice_id = new.id and voided_at is null;

  return new;
end;
$$;

revoke execute on function public.invoice_computed_columns() from anon, authenticated;

create trigger invoices_computed_columns before insert or update on public.invoices
  for each row execute function public.invoice_computed_columns();
