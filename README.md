# ResortManagement

[![CI](https://github.com/hieuDBMS/ResortManagement/actions/workflows/ci.yml/badge.svg)](https://github.com/hieuDBMS/ResortManagement/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A resort management system for rooms, bookings, guests, resort services and
billing, built with **Next.js**, **Supabase**, **Tailwind CSS** and **shadcn/ui**.

## Features (planned)

Full list with IDs and status: [docs/requirements.md](docs/requirements.md).
Release notes: [CHANGELOG.md](CHANGELOG.md).

- Room and room-type management with rates and live status
- Availability search and booking for guests
- Check-in and check-out for reception staff
- Housekeeping status updates
- Extra services (dining, spa, activities)
- Invoices and payments
- Role-based access for guests, receptionists, housekeeping and managers

## Tech stack

| Area      | Choice                                             |
|-----------|----------------------------------------------------|
| Framework | Next.js 16 (App Router), React 19, TypeScript      |
| Database  | Supabase (PostgreSQL, Auth, Storage)               |
| UI        | Tailwind CSS 4, shadcn/ui, lucide-react icons      |
| Testing   | Vitest, Testing Library                            |
| Quality   | ESLint, Prettier, EditorConfig, markdownlint, CI   |

The reasons are recorded in [ADR 0002](docs/adr/0002-tech-stack.md).

## Getting started

Requirements: Node.js 22+ and npm. Docker is needed only for local Supabase.

```bash
git clone https://github.com/hieuDBMS/ResortManagement.git
cd ResortManagement
npm install
cp .env.example .env.local
```

Then point the app at a Supabase project, using either option:

- **Hosted**: create a project at [supabase.com](https://supabase.com) and copy
  its URL and publishable key (Project Settings → API Keys) into `.env.local`.
- **Local**: run `npm run db:start` (needs Docker) and copy the API URL and
  publishable key it prints into `.env.local`.

Start the app:

```bash
npm run dev
```

Open <http://localhost:3000>.

## Scripts

| Command                         | What it does                                  |
|---------------------------------|-----------------------------------------------|
| `npm run dev`                   | Start the dev server                          |
| `npm run build` / `npm start`   | Production build / serve it                   |
| `npm run lint`                  | ESLint                                        |
| `npm run typecheck`             | TypeScript check                              |
| `npm run format`                | Format with Prettier                          |
| `npm test`                      | Run tests                                     |
| `npm run db:start` / `db:stop`  | Start / stop local Supabase                   |
| `npm run db:migration -- <name>`| Create a new SQL migration                    |
| `npm run db:reset`              | Rebuild the local DB from migrations and seed |
| `npm run db:types`              | Regenerate TypeScript types from the DB       |

## Project structure

```text
.
├── .github/          # CI, issue and PR templates, CODEOWNERS, Dependabot
├── docs/             # architecture.md and ADRs
├── public/           # static assets
├── src/
│   ├── app/          # Next.js routes
│   ├── components/   # UI components (shadcn/ui in components/ui)
│   ├── lib/          # Supabase clients, env, utilities
│   ├── types/        # generated database types
│   └── proxy.ts      # session refresh and route protection
├── supabase/         # Supabase CLI config and migrations
├── CLAUDE.md         # Guidance for Claude Code
└── CONTRIBUTING.md   # How we work: branches, commits, PRs
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
