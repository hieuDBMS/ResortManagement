-- Staff self sign-up with manager approval (FR-A08).
-- A self-registered account keeps role 'guest' (no console access) and
-- stores the role it asks for in requested_role until a manager approves.

alter table public.profiles
  add column requested_role public.user_role,
  add constraint profiles_requested_role_is_staff
    check (requested_role is null or requested_role <> 'guest');

comment on column public.profiles.requested_role is
  'Role asked for at sign-up; null once approved. Only a manager can approve.';

create index profiles_pending_idx on public.profiles (created_at)
  where requested_role is not null;

-- Approving copies requested_role into role, which the existing
-- protect_profile_columns trigger only allows for a manager. Users may not
-- change their own requested_role either.
create or replace function public.protect_profile_columns()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null
     and (new.role is distinct from old.role
          or new.is_active is distinct from old.is_active
          or new.email is distinct from old.email
          or new.requested_role is distinct from old.requested_role) then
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
