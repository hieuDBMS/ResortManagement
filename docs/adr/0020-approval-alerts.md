# 0020. Tell about purchase requests that wait or were approved

- Status: accepted
- Date: 2026-12-21
- Builds on: [ADR 0013](0013-fit-the-free-plans.md), [ADR 0015](0015-purchase-requests.md),
  [ADR 0019](0019-director-role.md)

## Context

The director should notice a new purchase request without looking for it, and approve it
easily (FR-P07). Managers should hear when one was approved (FR-P08). The app stays within the free plans (NFR-12).

## Decision

- **An open screen asks once a minute** (`/purchasing/alerts`), only for the director and managers
  and only while the screen is in view; also on coming back to it. The first list comes
  with the page.
- **The role decides what is told** (`alertKindFor`), not the right to approve: a manager may approve
  too, but hears only of approvals by others, for a week.
- **A new request is one whose id and version were not seen.** What was seen is kept in the
  browser, not in a table: nothing else needs it, and a second device announces once more.
- **The card never approves.** It leads to the request, where the items are read and the
  decision names the version on screen (ADR 0015). While a request is open only the number on
  the bell changes, so that nobody approves the wrong one.
- **The card stays until it is answered.** A message that leaves by itself is missed.

Rejected:

- **Supabase Realtime**: at once instead of within a minute, but a second session in the browser,
  a larger download and a migration. Approving does not need seconds.
- **Push notifications** for now: they arrive with the app closed, but need a table of devices, keys,
  a permission, and on an iPhone the app on the home screen.

## Consequences

- With the app closed nobody is told; staff can still send the link (FR-P06).
- A screen in view for eight hours asks about 480 times a day. Check Usage in Vercel if more
  people get the right to approve.
