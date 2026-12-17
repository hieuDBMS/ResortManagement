# CLAUDE.md

Guidance for Claude Code (claude.ai/code) when working in this repository.

## Project overview

ResortManagement is a resort management system for handling rooms, bookings,
guests and resort services (for example dining, spa and activities).

The repository is at an early stage: it contains only a README and a
.gitignore. The tech stack, folder layout and commands below are still to be
decided. Update this file as soon as they are.

## Tech stack

_To be decided._ Record the language, framework, database and package manager
here once chosen.

## Commands

_To be filled in once the stack is set up._

```bash
# install dependencies
# run the app locally
# run tests
# lint / format
```

## Core domain

- **Rooms**: room types, rates, capacity, status (available, occupied, cleaning, maintenance).
- **Guests**: guest profiles and contact details.
- **Bookings**: reservations linking guests to rooms for a date range; check-in and check-out.
- **Services**: extra resort services a guest can book or be charged for.
- **Billing**: invoices and payments for stays and services.

## Conventions

- Keep the default branch `main` deployable; do work on feature branches and merge through pull requests.
- Write clear commit messages in the imperative mood ("Add booking API", not "Added booking API").
- Add or update tests alongside every behaviour change.
- Never commit secrets. Keep configuration in environment variables and `.env` files, which are git-ignored.
- Keep this file up to date when the stack, commands or structure change.
