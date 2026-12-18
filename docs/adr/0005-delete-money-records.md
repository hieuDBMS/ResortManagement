# 0005. Delete incomes and expenses for good, keep the audit log

- Status: accepted
- Date: 2026-12-18

Replaces point 2 ("Delete" means cancel) of
[ADR 0003](0003-manual-finance-records.md).

## Context

"Xóa" used to cancel an income or expense with a reason and keep the row
(NFR-07). The project owner asked to delete several records at once and for
deleted records to be gone, not kept as cancelled.

## Decision

1. "Xóa" runs a real `DELETE`, for one or many records, after a
   confirmation and without a reason. Only managers may (RLS delete policy).
2. The `audit_log` trigger still stores the deleted row, who deleted it and
   when. The owner chose this over removing every trace. No screen shows it.
3. The cancel columns (`void_reason`, `voided_at`, `voided_by`) stay, for
   records cancelled before this change. The app no longer cancels.

## Consequences

- A deleted record cannot be restored from the app. A database administrator
  can read it from `audit_log.old_data`.
- Numbers (`PT-`, `PC-`) are not reused, so a gap in the numbers shows that a
  record was deleted.
- Reports of past months change when their records are deleted; locking
  months is still planned.
