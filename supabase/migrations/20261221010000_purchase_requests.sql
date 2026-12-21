-- Purchase requests (FR-P01 to FR-P06, ADR 0015): staff propose what to buy, a
-- manager approves or rejects it.
--
-- Rules kept by the database:
--   * Only a manager approves, rejects or takes a decision back.
--   * An approved request does not change. Changing a rejected one asks again.
--   * Every update raises `version`. The app names the version it shows, so
--     nobody approves something other than what is on their screen.

create type public.purchase_request_status as enum ('pending', 'approved', 'rejected');

-- The total of the items that have a price, or null when the list is not valid:
--   [{"name": "Khăn tắm", "quantity": 10, "unit": "cái", "unit_price": 85000,
--     "url": "https://...", "image_url": "https://...", "note": ""}]
-- A price that is not known yet is null. Links must be http(s): they are shown
-- as links, and "javascript:" would run in the browser of whoever clicks.
create function public.purchase_items_total(p_items jsonb)
returns bigint
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_item jsonb;
  v_total numeric := 0;
begin
  if jsonb_typeof(p_items) is distinct from 'array'
    or jsonb_array_length(p_items) not between 1 and 100
  then
    return null;
  end if;
  for v_item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_item) <> 'object'
      or jsonb_typeof(v_item -> 'name') is distinct from 'string'
      or length(trim(v_item ->> 'name')) not between 1 and 200
      or jsonb_typeof(v_item -> 'unit') is distinct from 'string'
      or jsonb_typeof(v_item -> 'note') is distinct from 'string'
      or jsonb_typeof(v_item -> 'quantity') is distinct from 'number'
      or coalesce(jsonb_typeof(v_item -> 'unit_price'), '') not in ('number', 'null')
      or coalesce(jsonb_typeof(v_item -> 'url'), '') not in ('string', 'null')
      or coalesce(jsonb_typeof(v_item -> 'image_url'), '') not in ('string', 'null')
    then
      return null;
    end if;
    if (v_item ->> 'quantity')::numeric <= 0
      or (v_item ->> 'quantity')::numeric > 100000
      or (v_item ->> 'unit_price')::numeric not between 0 and 100000000000
      or v_item ->> 'url' !~* '^https?://'
      or length(v_item ->> 'url') > 2000
      or v_item ->> 'image_url' !~* '^https://'
      or length(v_item ->> 'image_url') > 2000
    then
      return null;
    end if;
    v_total := v_total + round(
      (v_item ->> 'quantity')::numeric * coalesce((v_item ->> 'unit_price')::numeric, 0)
    );
  end loop;
  return v_total::bigint;
end;
$$;

create table public.purchase_requests (
  id uuid primary key default gen_random_uuid(),
  number text not null default '' unique,
  request_date date not null default (now() at time zone 'Asia/Ho_Chi_Minh')::date,
  title text not null check (length(trim(title)) between 1 and 200),
  reason text,
  department_id uuid references public.departments (id),
  needed_by date,
  items jsonb not null,
  -- Worked out from the items by the trigger below.
  total_amount bigint not null default 0,
  status public.purchase_request_status not null default 'pending',
  version integer not null default 1,
  decision_note text,
  decided_at timestamptz,
  decided_by uuid references public.profiles (id),
  -- Names as they were: staff cannot read each other's profiles.
  decided_by_name text,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id),
  created_by_name text,
  updated_at timestamptz not null default now(),
  constraint purchase_requests_rejected_needs_note check (
    status <> 'rejected' or length(trim(coalesce(decision_note, ''))) > 0
  )
);

create index purchase_requests_pending_idx on public.purchase_requests (created_at)
  where status = 'pending';

create function public.guard_purchase_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_changed boolean;
begin
  select coalesce(nullif(trim(full_name), ''), email) into v_name
    from public.profiles where id = auth.uid();

  new.title := trim(new.title);
  new.total_amount := public.purchase_items_total(new.items);
  if new.total_amount is null then
    raise exception 'Danh sách hàng chưa hợp lệ. Kiểm tra lại tên, số lượng, giá và link.'
      using errcode = 'P0001', hint = 'items_invalid';
  end if;

  if tg_op = 'INSERT' then
    new.status := 'pending';
    new.version := 1;
    new.created_at := now();
    new.created_by_name := v_name;
  else
    new.number := old.number;
    new.request_date := old.request_date;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.created_by_name := old.created_by_name;
    new.version := old.version + 1;

    v_changed :=
      (new.title, new.reason, new.department_id, new.needed_by, new.items)
      is distinct from
      (old.title, old.reason, old.department_id, old.needed_by, old.items);
    if v_changed then
      if old.status = 'approved' then
        raise exception 'Đề xuất % đã duyệt nên không sửa được. Quản lý bỏ duyệt trước rồi mới sửa.', old.number
          using errcode = 'P0001', hint = 'already_approved';
      end if;
      -- What is new has not been looked at, whoever wrote it.
      new.status := 'pending';
    end if;

    if new.status <> old.status
      and not (old.status = 'rejected' and new.status = 'pending')
      and not public.is_manager()
    then
      raise exception 'Chỉ quản lý được duyệt hoặc từ chối đề xuất.'
        using errcode = '42501';
    end if;
  end if;

  if new.status = 'pending' then
    new.decision_note := null;
    new.decided_at := null;
    new.decided_by := null;
    new.decided_by_name := null;
  elsif new.status <> old.status then
    new.decided_at := now();
    new.decided_by := auth.uid();
    new.decided_by_name := v_name;
  else
    new.decision_note := old.decision_note;
    new.decided_at := old.decided_at;
    new.decided_by := old.decided_by;
    new.decided_by_name := old.decided_by_name;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function public.guard_purchase_request() from public, anon, authenticated;

create trigger purchase_requests_guard
  before insert or update on public.purchase_requests
  for each row execute function public.guard_purchase_request();
create trigger purchase_requests_number before insert on public.purchase_requests
  for each row execute function public.assign_doc_number('DX', 'request_date');
create trigger purchase_requests_audit
  after insert or update or delete on public.purchase_requests
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------- Access

alter table public.purchase_requests enable row level security;

create policy "Staff read purchase requests" on public.purchase_requests
  for select to authenticated using ((select public.is_staff()));
create policy "Staff add their own purchase requests" on public.purchase_requests
  for insert to authenticated
  with check ((select public.is_staff()) and created_by = (select auth.uid()));
create policy "Requester or manager changes purchase requests" on public.purchase_requests
  for update to authenticated
  using ((select public.is_manager())
         or ((select public.is_staff()) and created_by = (select auth.uid())))
  with check ((select public.is_manager())
         or ((select public.is_staff()) and created_by = (select auth.uid())));
create policy "Requester or manager deletes purchase requests" on public.purchase_requests
  for delete to authenticated
  using ((select public.is_manager())
         or ((select public.is_staff()) and created_by = (select auth.uid())
             and status <> 'approved'));

revoke all on public.purchase_requests from anon, authenticated;
grant select, insert, update, delete on public.purchase_requests to authenticated;
grant all on public.purchase_requests to service_role;
