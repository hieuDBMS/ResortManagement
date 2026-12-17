# CLAUDE.md

Guidance for Claude Code (claude.ai/code) when working in this repository.

## Project overview

ResortManagement is a resort management system for rooms, guests, bookings,
resort services and billing. Users are guests, receptionists, housekeeping
staff and managers. See [docs/architecture.md](docs/architecture.md) for the
domain modules and business rules.

## Current state

The repository has its engineering setup (docs, templates, CI checks) but no
application code yet. The tech stack has not been chosen. When it is, record
it in a new ADR under `docs/adr/` and fill in the sections marked
"To be filled in" below.

## Tech stack

_To be filled in._

## Commands

_To be filled in._ Keep this list accurate; it is how you verify your work.

```bash
# install dependencies
# run the app locally
# run all tests
# run a single test
# lint and format
```

## Repository layout

- `.github/` — CI workflow, issue and PR templates, CODEOWNERS, Dependabot.
- `docs/architecture.md` — users, modules, business rules, design.
- `docs/adr/` — Architecture Decision Records (copy `template.md`).
- `CONTRIBUTING.md` — branch naming, Conventional Commits, PR process.

## Domain rules to respect

- No overlapping bookings for the same room.
- Check-in only for confirmed bookings, on or after the start date.
- A room must be clean before it is assigned to a new guest.
- A stay's invoice includes room charges plus all services used.

## How to work in this repo

- Work on a branch (`feat/...`, `fix/...`, `chore/...`), never commit directly to `main` for feature work.
- Use Conventional Commits: `feat(booking): add check-in endpoint`.
- Add or update tests with every behaviour change, and run tests and lint before saying a task is done.
- Follow `.editorconfig` (UTF-8, LF, 2-space indent; 4 spaces for C#, Java, Python).
- Markdown must pass markdownlint (config in `.markdownlint.jsonc`).
- Never commit secrets; use environment variables and the git-ignored `.env`.
- Record significant technical decisions as an ADR.
- Update this file and the README when commands, stack or structure change.
