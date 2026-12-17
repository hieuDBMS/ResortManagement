# CLAUDE.md

Guidance for Claude Code (claude.ai/code) when working in this repository.

@AGENTS.md

## Project overview

ResortManagement is a resort management system for rooms, guests, bookings,
resort services and billing. Users are guests, receptionists, housekeeping
staff and managers. See [docs/architecture.md](docs/architecture.md) for the
domain modules and business rules, [docs/requirements.md](docs/requirements.md)
for what the system must do, and [docs/adr](docs/adr) for decisions.

## Requirements and documentation (always)

Whenever the user gives a new requirement, changes an existing one, or drops
one, record it in the docs **in the same change**, before or together with
the code. Do this even if the user does not ask for it.

1. Update [docs/requirements.md](docs/requirements.md): add a row with a new
   ID, or edit / mark `Changed` / mark `Removed` the existing row (never reuse
   IDs), and add a line to its "Change history" table with the date and who asked.
2. Add an entry under `[Unreleased]` in [CHANGELOG.md](CHANGELOG.md) for any
   user-visible change (Added / Changed / Fixed / Removed).
3. If the change affects design, the domain rules or the data model, update
   [docs/architecture.md](docs/architecture.md) and the "Domain rules" section
   below. For a significant technical decision, add an ADR in `docs/adr`.
4. When the requirement is implemented, set its status to `Done`.
5. Reference requirement IDs in commits and PRs, e.g. `feat(booking): add check-in (FR-B04)`.
6. If a request conflicts with an existing requirement, point out the conflict
   and ask before changing either.

## Tech stack

- **Next.js 16** (App Router, React 19, TypeScript strict), see ADR 0002
- **Supabase** (PostgreSQL, Auth, Storage) via `@supabase/ssr` and `@supabase/supabase-js`
- **Tailwind CSS 4** and **shadcn/ui** (components live in `src/components/ui`)
- **Vitest** and **Testing Library** for tests
- **ESLint** and **Prettier** (with the Tailwind class-sorting plugin)
- Node.js 22 (see `.nvmrc`), npm

## Commands

```bash
npm install            # install dependencies
npm run dev            # start the dev server on http://localhost:3000
npm run build          # production build
npm run lint           # ESLint
npm run typecheck      # generate route types, then tsc --noEmit
npm run format         # format with Prettier (format:check to verify)
npm test               # run all tests once
npx vitest run src/lib/env.test.ts   # run a single test file

npm run db:start       # start local Supabase (needs Docker)
npm run db:stop        # stop local Supabase
npm run db:migration -- <name>       # create a new SQL migration
npm run db:reset       # rebuild the local DB from migrations and seed
npm run db:types       # regenerate src/types/database.ts from the local DB
```

Before saying a task is done, run `npm run format:check`, `npm run lint`,
`npm run typecheck` and `npm test`. CI runs the same checks plus `npm run build`.

## Repository layout

```text
src/
  app/                 # routes (App Router): pages, layouts, route handlers
  components/ui/       # shadcn/ui components (owned code, edit freely)
  lib/
    env.ts             # reads and validates public Supabase env vars
    supabase/
      client.ts        # Supabase client for Client Components
      server.ts        # Supabase client for Server Components / Actions / Route Handlers
      proxy.ts         # session refresh + route protection, used by src/proxy.ts
    utils.ts           # cn() class-name helper
  proxy.ts             # Next.js proxy (formerly "middleware")
  types/database.ts    # generated Supabase types (npm run db:types)
supabase/              # Supabase CLI config, migrations, seed
docs/                  # architecture and ADRs
```

## Working with Supabase

- Use `@/lib/supabase/server` in server code and `@/lib/supabase/client` in
  Client Components. Create a new server client per request; never share one.
- To check who is signed in on the server, use `supabase.auth.getClaims()`
  (verifies the JWT) or `getUser()`. Never trust `getSession()` on the server.
- Every schema change is a migration in `supabase/migrations` (never edit the
  database by hand). After a migration, run `npm run db:types`.
- Every table must have row level security enabled with explicit policies.
- Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  may be used in browser code. A secret / service-role key must only ever be
  used in server code and must never be prefixed with `NEXT_PUBLIC_`.
- Add routes that need a signed-in user to `PROTECTED_PREFIXES` in
  `src/lib/supabase/proxy.ts`.

## Next.js notes

- This is Next.js 16: `middleware.ts` is now `src/proxy.ts`, and
  `cacheComponents` is enabled. Read the docs in `node_modules/next/dist/docs/`
  before using an API you are unsure about.
- Prefer Server Components; add `"use client"` only where interactivity needs it.
- Use Server Actions for mutations.

## UI

- Add shadcn/ui components with `npx shadcn@latest add <component>`.
- Use the theme tokens (`bg-background`, `text-muted-foreground`, ...) from
  `src/app/globals.css` instead of raw colours.
- Combine classes with `cn()` from `@/lib/utils`.

## Domain rules to respect

- No overlapping bookings for the same room.
- Check-in only for confirmed bookings, on or after the start date.
- A room must be clean before it is assigned to a new guest.
- A stay's invoice includes room charges plus all services used.

## How to work in this repo

- Work on a branch (`feat/...`, `fix/...`, `chore/...`) and merge through a PR.
- Use Conventional Commits: `feat(booking): add check-in endpoint`.
- Add or update tests with every behaviour change.
- Follow `.editorconfig`; Markdown must pass markdownlint.
- Never commit secrets; use `.env.local` (git-ignored). Keep `.env.example` up to date.
- Record significant technical decisions as an ADR in `docs/adr`.
- Update this file and the README when commands, stack or structure change.
