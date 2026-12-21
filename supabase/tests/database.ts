import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { PGlite } from "@electric-sql/pglite";

const MIGRATIONS = join(process.cwd(), "supabase", "migrations");

/** The parts of Supabase that the migrations and policies rely on. */
const SUPABASE = `
  create role anon; create role authenticated; create role service_role bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  create schema auth;
  grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (
    id uuid primary key default gen_random_uuid(), email text,
    raw_user_meta_data jsonb default '{}', last_sign_in_at timestamptz,
    created_at timestamptz default now());
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
`;

/**
 * An empty database with every migration applied: real Postgres inside the test
 * process, so row level security, constraints and functions run without Docker.
 */
export async function createDatabase() {
  const db = new PGlite();
  await db.exec(SUPABASE);
  for (const file of readdirSync(MIGRATIONS).sort()) {
    await db.exec(readFileSync(join(MIGRATIONS, file), "utf8"));
  }

  /** Runs one statement as a signed-in user, the way the API does. */
  async function as<T = Record<string, unknown>>(
    user: string | null,
    sql: string,
    params: unknown[] = [],
  ): Promise<T[]> {
    return db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [
        user ?? "",
      ]);
      await tx.exec(`set local role ${user ? "authenticated" : "anon"}`);
      return (await tx.query<T>(sql, params)).rows;
    });
  }

  async function createUser(name: string, role: string): Promise<string> {
    const { rows } = await db.query<{ id: string }>(
      "insert into auth.users (email) values ($1) returning id",
      [`${name}@example.com`],
    );
    await db.query("update public.profiles set role = $2 where id = $1", [
      rows[0].id,
      role,
    ]);
    return rows[0].id;
  }

  return { db, as, createUser };
}
