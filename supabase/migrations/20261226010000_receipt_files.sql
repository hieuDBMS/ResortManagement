-- Photos of bills and of goods bought (FR-F26, ADR 0026). The pictures lie in the owner's
-- Google Drive, because the free plan of Supabase has no room for them. These tables only say
-- which picture belongs to which record.

create table public.receipt_files (
  -- Chosen by the phone, so that a picture sent twice is kept once.
  id uuid primary key,
  drive_id text not null unique check (length(drive_id) between 1 and 200),
  name text not null check (length(trim(name)) > 0),
  mime_type text not null
    check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size integer not null check (size > 0),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id)
);

-- One photo can show several receipts, and a receipt can take several photos.
create table public.receipt_links (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references public.receipt_files (id) on delete cascade,
  income_id uuid references public.incomes (id) on delete cascade,
  expense_id uuid references public.expenses (id) on delete cascade,
  document_id uuid references public.stock_documents (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint receipt_links_one_record check (num_nonnulls(income_id, expense_id, document_id) = 1),
  unique nulls not distinct (file_id, income_id, expense_id, document_id)
);

create index receipt_links_income_idx on public.receipt_links (income_id)
  where income_id is not null;
create index receipt_links_expense_idx on public.receipt_links (expense_id)
  where expense_id is not null;
create index receipt_links_document_idx on public.receipt_links (document_id)
  where document_id is not null;

-- Editing a stock document writes a new version (FR-I11): the photos go along with it.
create function public.keep_photos_of_document()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.receipt_links l set document_id = d.id
    from public.stock_documents d
   where d.replaces = new.id and l.document_id = new.id;
  return null;
end;
$$;

create trigger stock_documents_keep_photos after update of voided_at on public.stock_documents
  for each row when (old.voided_at is null and new.voided_at is not null)
  execute function public.keep_photos_of_document();

-- A photo can arrive after that, from a phone that had no network: it goes to the version
-- that counts now.
create function public.link_newest_document()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next uuid;
begin
  loop
    select d.id into v_next from public.stock_documents d where d.replaces = new.document_id;
    exit when v_next is null;
    new.document_id := v_next;
  end loop;
  return new;
end;
$$;

create trigger receipt_links_newest_document before insert on public.receipt_links
  for each row when (new.document_id is not null)
  execute function public.link_newest_document();

create trigger receipt_files_audit after insert or update or delete on public.receipt_files
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------- Access

alter table public.receipt_files enable row level security;
alter table public.receipt_links enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['receipt_files', 'receipt_links'] loop
    execute format(
      'create policy "Finance staff read %1$s" on public.%1$I for select to authenticated using ((select public.can_read_finance()))', t);
    execute format(
      'create policy "Managers insert %1$s" on public.%1$I for insert to authenticated with check ((select public.is_manager()))', t);
    execute format(
      'create policy "Managers delete %1$s" on public.%1$I for delete to authenticated using ((select public.is_manager()))', t);
  end loop;
end;
$$;

revoke all on public.receipt_files, public.receipt_links from anon, authenticated;
grant select, insert, delete on public.receipt_files, public.receipt_links to authenticated;
grant all on public.receipt_files, public.receipt_links to service_role;

revoke execute on function public.keep_photos_of_document() from public, anon, authenticated;
revoke execute on function public.link_newest_document() from public, anon, authenticated;
