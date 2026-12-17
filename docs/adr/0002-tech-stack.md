# 0002. Tech stack: Next.js, Supabase, Tailwind CSS and shadcn/ui

- Status: accepted
- Date: 2026-12-17

## Context

We need a fast, modern stack that one developer or a small team can build and
run without managing servers. The database must be PostgreSQL with built-in
authentication and row level security.

## Decision

- **Frontend and server**: Next.js (App Router) with React and TypeScript.
- **Database, auth and storage**: Supabase (PostgreSQL), accessed with
  `@supabase/supabase-js` and `@supabase/ssr` for cookie-based auth.
- **Styling and UI**: Tailwind CSS with shadcn/ui components (code copied into
  `src/components/ui`, so we own and can change it).
- **Testing**: Vitest and Testing Library for unit and component tests.
- **Quality**: ESLint, Prettier, TypeScript strict mode, all enforced in CI.
- **Schema changes**: Supabase CLI migrations in `supabase/migrations`.

## Consequences

- One language (TypeScript) across UI, server code and database types.
- Server Components and Server Actions let us query Supabase on the server
  without building a separate API at first.
- Security depends on row level security policies: every table must have RLS
  enabled with explicit policies.
- We depend on Supabase as a hosted service; the local Supabase CLI (Docker)
  gives us a full local copy for development.
