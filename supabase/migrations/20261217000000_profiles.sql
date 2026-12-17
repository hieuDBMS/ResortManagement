-- Foundation, part 1: user roles and profiles (FR-A01, FR-A05, FR-A06).
-- See docs/database-plan.md, sections 2, 4 and 5.1.

create type public.user_role as enum ('guest', 'receptionist', 'housekeeping', 'manager');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  full_name text not null default '',
  phone text,
  role public.user_role not null default 'guest',
  is_active boolean not null default true,
  last_sign_in_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'One row per auth user. The role decides what the user may see and change.';

alter table public.profiles enable row level security;

-- Role helpers. The role is read from profiles (not the JWT), so a change
-- takes effect immediately. An inactive profile has no role.

create function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

create function public.is_manager()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_user_role() = 'manager', false)
$$;

create function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    public.current_user_role() in ('receptionist', 'housekeeping', 'manager'),
    false
  )
$$;

revoke execute on function public.current_user_role() from anon;
revoke execute on function public.is_manager() from anon;
revoke execute on function public.is_staff() from anon;

-- Policies: everyone reads and edits their own profile; managers read and
-- edit all. Rows are created by the trigger below, never by clients.

create policy "Users read their own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy "Managers read all profiles"
  on public.profiles for select to authenticated
  using ((select public.is_manager()));

create policy "Users update their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "Managers update any profile"
  on public.profiles for update to authenticated
  using ((select public.is_manager()))
  with check ((select public.is_manager()));

-- Only a manager may change role, status or email, and nobody may change
-- their own role or status (so the last manager cannot lock themselves out).
-- Server-side admin code (service role, no auth.uid()) is not restricted.

create function public.protect_profile_columns()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null
     and (new.role is distinct from old.role
          or new.is_active is distinct from old.is_active
          or new.email is distinct from old.email) then
    if new.id = auth.uid() then
      raise exception 'You cannot change your own role, status or email here'
        using errcode = '42501';
    end if;
    if not public.is_manager() then
      raise exception 'Only a manager can change role, status or email'
        using errcode = '42501';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_before_update
  before update on public.profiles
  for each row execute function public.protect_profile_columns();

-- Keep profiles in step with auth.users. A new user always starts as a
-- guest: the role is never taken from user metadata, which the user controls.

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.handle_user_updated()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
     set email = coalesce(new.email, ''),
         last_sign_in_at = new.last_sign_in_at
   where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_updated
  after update of email, last_sign_in_at on auth.users
  for each row execute function public.handle_user_updated();

-- Profiles for users that existed before this migration.
insert into public.profiles (id, email, full_name, last_sign_in_at)
select u.id,
       coalesce(u.email, ''),
       coalesce(u.raw_user_meta_data ->> 'full_name', ''),
       u.last_sign_in_at
  from auth.users u
on conflict (id) do nothing;
