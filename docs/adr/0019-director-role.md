# 0019. A director who reads everything and approves purchases

- Status: accepted
- Date: 2026-12-21
- Builds on: [ADR 0015](0015-purchase-requests.md), [ADR 0016](0016-attendance.md)

## Context

The boss wants an account to follow the resort and approve purchase requests, without
being able to change anything else by accident (FR-A09). Until now only managers could
approve or see attendance and pay, and managers can write everything.

## Decision

- **A fifth role, `director`**, not a flag on managers: a role is what every policy
  already asks for, and one account keeps one role (FR-A01).
- **`is_manager()` stays false for a director.** Every write already asks it, so all of them
  stay closed, also those added later. What a director gets is added by name.
- **Rights are named after what they allow**: `can_read_people()`, `can_request_purchases()` and
  `can_approve_purchases()` in SQL, and the same three in `src/lib/permissions.ts` for the
  screens. No permission tables: nobody needs to change rights while the app runs.
- **`is_staff()` now only means reading.** It used to allow writing a purchase request, which
  a director may not.
- **The trigger guards the content.** A policy cannot see which columns change, so the trigger on
  `purchase_requests` refuses a change of the content by a director.
- **Managers keep approving.** The request did not take that away.
- **A sign-in name is an email underneath** (FR-A10): Supabase signs in with an email, so "dunghoa"
  becomes `dunghoa@resort.internal`, a domain reserved for private use where no mail arrives.

## Consequences

- The database refuses a write even if a screen forgets to hide its button.
- `supabase/tests/director.test.ts` tries to write to every table, so a new table that lets a
  director write fails the tests.
- An account with only a sign-in name cannot reset its password by email.
- The migration that adds the role is a file of its own: Postgres cannot use a new enum value in
  the transaction that adds it.
