-- "Xóa" on an income or expense now deletes the row for good (FR-F12,
-- ADR 0005); before, no delete policy existed and records were only cancelled.
--
-- The audit triggers already log deletes: audit_log keeps the old row, who
-- deleted it and when. Numbers come from doc_counters, so the number of a
-- deleted record is never used again.

create policy "Managers delete incomes" on public.incomes
  for delete to authenticated using ((select public.is_manager()));

create policy "Managers delete expenses" on public.expenses
  for delete to authenticated using ((select public.is_manager()));
