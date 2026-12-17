# Requirements

The single source of truth for what ResortManagement must do. Every new or
changed requirement is recorded here **before or together with** the code
that implements it. See "How to update this document" at the end.

Status values: `Proposed` · `Accepted` · `In progress` · `Done` · `Changed` · `Removed`

## Functional requirements

### Rooms

| ID     | Requirement                                                                        | Priority | Status   | Added      |
|--------|------------------------------------------------------------------------------------|----------|----------|------------|
| FR-R01 | Managers can create, edit and deactivate room types with name, capacity and rate.  | Must     | Proposed | 2026-12-17 |
| FR-R02 | Managers can create, edit and deactivate rooms and assign each to a room type.     | Must     | Proposed | 2026-12-17 |
| FR-R03 | Staff can see and update each room's status: available, occupied, cleaning, maintenance. | Must | Proposed | 2026-12-17 |

### Guests

| ID     | Requirement                                                              | Priority | Status   | Added      |
|--------|--------------------------------------------------------------------------|----------|----------|------------|
| FR-G01 | Guests can sign up and sign in with email.                               | Must     | Proposed | 2026-12-17 |
| FR-G02 | Staff can create and edit guest profiles with contact details.           | Must     | Proposed | 2026-12-17 |
| FR-G03 | Staff can view a guest's stay history.                                   | Should   | Proposed | 2026-12-17 |

### Bookings

| ID     | Requirement                                                                            | Priority | Status   | Added      |
|--------|----------------------------------------------------------------------------------------|----------|----------|------------|
| FR-B01 | Guests can search room availability by date range and number of guests.                | Must     | Proposed | 2026-12-17 |
| FR-B02 | Guests and staff can create, view and cancel bookings.                                 | Must     | Proposed | 2026-12-17 |
| FR-B03 | A room can never have two bookings with overlapping dates.                             | Must     | Proposed | 2026-12-17 |
| FR-B04 | Receptionists can check in a confirmed booking on or after its start date.             | Must     | Proposed | 2026-12-17 |
| FR-B05 | Receptionists can check out a guest; the room then moves to "cleaning".                | Must     | Proposed | 2026-12-17 |
| FR-B06 | A room must be marked clean before it can be assigned to a new guest.                  | Must     | Proposed | 2026-12-17 |

### Services

| ID     | Requirement                                                                     | Priority | Status   | Added      |
|--------|---------------------------------------------------------------------------------|----------|----------|------------|
| FR-S01 | Managers can define resort services (dining, spa, activities) with prices.      | Should   | Proposed | 2026-12-17 |
| FR-S02 | Staff can add services used by a guest to their stay.                           | Should   | Proposed | 2026-12-17 |

### Billing

| ID      | Requirement                                                                 | Priority | Status   | Added      |
|---------|-----------------------------------------------------------------------------|----------|----------|------------|
| FR-BL01 | The system creates an invoice for each stay with room charges and services. | Must     | Proposed | 2026-12-17 |
| FR-BL02 | Staff can record payments against an invoice and see the remaining balance. | Must     | Proposed | 2026-12-17 |

### Access control

| ID     | Requirement                                                                                  | Priority | Status   | Added      |
|--------|----------------------------------------------------------------------------------------------|----------|----------|------------|
| FR-A01 | Users have one role: guest, receptionist, housekeeping or manager.                           | Must     | Proposed | 2026-12-17 |
| FR-A02 | Each role only sees and changes the data it needs (enforced by row level security).          | Must     | Proposed | 2026-12-17 |
| FR-A03 | Signed-out users are redirected to the login page from protected pages.                      | Must     | Done     | 2026-12-17 |

## Non-functional requirements

| ID     | Requirement                                                                  | Status   | Added      |
|--------|------------------------------------------------------------------------------|----------|------------|
| NFR-01 | Data is stored in Supabase (PostgreSQL) with RLS enabled on every table.     | Accepted | 2026-12-17 |
| NFR-02 | The web app is built with Next.js, TypeScript, Tailwind CSS and shadcn/ui.  | Done     | 2026-12-17 |
| NFR-03 | Pages are responsive and usable on mobile, tablet and desktop.               | Accepted | 2026-12-17 |
| NFR-04 | Every change passes formatting, lint, type-check, tests and build in CI.     | Done     | 2026-12-17 |
| NFR-05 | No secrets are committed; configuration comes from environment variables.    | Done     | 2026-12-17 |

## Change history

Record every change to the requirements above, newest first.

| Date       | IDs | Change                                   | Requested by |
|------------|-----|------------------------------------------|--------------|
| 2026-12-17 | all | Initial requirements captured.           | hieuminh     |

## How to update this document

1. **New requirement**: add a row with the next free ID in its section, status
   `Proposed` (or `Accepted` if agreed), and today's date.
2. **Changed requirement**: edit the row in place, set status `Changed` until
   implemented, and describe the old and new behaviour in "Change history".
3. **Removed requirement**: keep the row, set status `Removed`, never reuse its ID.
4. **Implemented**: set status `Done` in the same PR as the code.
5. Add a line to "Change history" for every change, and a user-facing entry to
   [CHANGELOG.md](../CHANGELOG.md) when behaviour changes.
6. Reference requirement IDs in issues, PRs and commits, e.g. `feat(booking): add check-in (FR-B04)`.
