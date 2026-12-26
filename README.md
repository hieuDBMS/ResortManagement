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
- Incomes and expenses, with receipts read from a photo
- Purchase requests filled in from product links and lists, approved by the manager
- Role-based access for guests, receptionists, housekeeping, managers and the director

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

## Staff accounts (Tài khoản nhân viên)

Only staff (manager, director, receptionist, housekeeping) can sign in at `/login`.
There is never a confirmation email: accounts are created already confirmed.
Staff can also sign up on the **Đăng ký** tab of `/login`, choosing their
role; they can sign in once a manager approves them under **Chờ duyệt** on
`/staff`.

1. **Apply the migrations** to your Supabase project (creates `profiles`
   and the roles). Hosted: `npx supabase login`,
   `npx supabase link --project-ref <ref>`, then `npm run db:push`. Or paste
   `supabase/migrations/*.sql` into the dashboard's SQL Editor.
   Local: `npm run db:reset`.
2. **Add the secret key** to `.env.local` as `SUPABASE_SECRET_KEY`
   (Project Settings → API Keys → Secret keys). It stays on the server.
3. **Create the first manager**:

   ```bash
   npm run user:create -- --email quanly@resort.vn --password "MatKhau123" --role manager --name "Nguyễn Văn A"
   ```

   Or create a user in the dashboard (**Authentication → Users → Add user**,
   tick "Auto Confirm User") and run in the SQL Editor:
   `update public.profiles set role = 'manager' where email = 'quanly@resort.vn';`
4. **Add other staff**: sign in as a manager, open **Tài khoản** (`/staff`)
   and click **Thêm nhân viên**. `npm run user:create` with
   `--role director`, `--role receptionist` or `--role housekeeping` also works.
   A director ("Giám đốc") sees everything and only approves purchase requests.
   Instead of an email, an account can have a plain sign-in name such as `dunghoa`.

To stop Supabase sending confirmation emails for any other sign-up, turn off
**Authentication → Sign In / Providers → Email → Confirm email** in the
dashboard (already off for local Supabase in `supabase/config.jsonc`).

To check the whole flow against your Supabase project (after steps 1 and 2),
run `npm run test:e2e`. It creates throw-away `e2e-*@example.com` accounts,
checks sign-up without email confirmation, approval and row level security,
and deletes the accounts again.

## Deploying

The app runs on Vercel with a hosted Supabase project. Follow
[docs/deployment.md](docs/deployment.md): the checks to run before each deploy,
Supabase and Vercel settings, environment variables, the first manager,
rollback and troubleshooting.

## Scripts

| Command                         | What it does                                  |
|---------------------------------|-----------------------------------------------|
| `npm run dev`                   | Start the dev server                          |
| `npm run build` / `npm start`   | Production build / serve it                   |
| `npm run lint`                  | ESLint                                        |
| `npm run typecheck`             | TypeScript check                              |
| `npm run format`                | Format with Prettier                          |
| `npm test`                      | Run tests, including the SQL rules (PGlite)   |
| `npm run db:start` / `db:stop`  | Start / stop local Supabase                   |
| `npm run db:migration -- <name>`| Create a new SQL migration                    |
| `npm run db:reset`              | Rebuild the local DB from migrations and seed |
| `npm run db:types`              | Regenerate TypeScript types from the DB       |
| `npm run db:push`               | Apply migrations to the linked hosted project |
| `npm run db:types:remote`       | Regenerate TypeScript types from the hosted DB |
| `npm run user:create -- ...`    | Create a confirmed staff account with a role  |
| `npm run drive:connect`         | Connect the Google Drive that keeps photos of bills |
| `npm run test:e2e`              | Check sign-up, approval and RLS on Supabase   |
| `npm run test:e2e:finance`      | Check finance rules on Supabase, then clean up |
| `npm run test:e2e:menu`         | Check the QR menu on Supabase, then clean up  |

## Project structure

```text
.
├── .github/          # CI, issue and PR templates, CODEOWNERS, Dependabot
├── docs/             # requirements, architecture, plans and ADRs
├── public/           # static assets
├── scripts/          # admin scripts (create-user.mjs)
├── src/
│   ├── app/          # Next.js routes ((manager)/ console, login/)
│   ├── components/   # UI components (ui/ shadcn, manager/, charts/)
│   ├── festive/      # holiday themes and music, see its README
│   ├── lib/          # Supabase clients, formatting, navigation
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
