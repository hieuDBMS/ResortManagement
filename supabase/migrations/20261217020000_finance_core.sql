-- Finance core: invoices, incomes and expenses entered by hand
-- (FR-BL02, FR-BL03, FR-BL04, FR-F03, FR-F06, FR-F07, FR-E02, FR-E04, FR-E05, NFR-07).
-- See docs/database-plan.md section 5.5 and docs/adr/0003-manual-finance-records.md.
--
-- Rules kept by the database, so every screen and report sees the same numbers:
--   * An invoice payment IS an income row with invoice_id set. invoices.paid
--     is recomputed from those incomes; invoices.status is a generated column.
--   * Money documents are never deleted. "Xóa" in the UI cancels the record
--     with a reason; cancelled rows are excluded from every total.
--   * Every insert, update and cancel is written to audit_log.
--   * An expense at or above app_settings.approval_threshold can only be
--     approved or paid by a manager (who is recorded as the approver).

-- ---------------------------------------------------------------- Enums

create type public.invoice_status as enum ('unpaid', 'partial', 'paid', 'void');
create type public.invoice_line_kind as enum ('room', 'service', 'discount', 'other');
create type public.expense_status as enum (
  'draft', 'pending_approval', 'approved', 'paid', 'rejected', 'void'
);
create type public.payment_kind as enum ('cash', 'bank', 'card', 'ewallet', 'ota', 'credit');
create type public.account_kind as enum ('cash', 'bank', 'ewallet', 'clearing');

-- ---------------------------------------------------------------- Helpers

-- Receptionists and managers may read finance data (database-plan section 4).
create function public.can_read_finance()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_user_role() in ('receptionist', 'manager'), false)
$$;

revoke execute on function public.can_read_finance() from anon;

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Human-readable numbers per prefix and month: HD-2612-0001, PT-2612-0001.
-- The counter row is locked by the upsert, so two users never get the same number.
create table public.doc_counters (
  prefix text not null,
  period text not null,
  last_value integer not null default 0,
  primary key (prefix, period)
);

alter table public.doc_counters enable row level security;
-- No policies: only the security definer function below touches it.

create function public.next_doc_number(p_prefix text, p_date date)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period text := to_char(p_date, 'YYMM');
  v_value integer;
begin
  insert into public.doc_counters as c (prefix, period, last_value)
  values (p_prefix, v_period, 1)
  on conflict (prefix, period)
    do update set last_value = c.last_value + 1
  returning last_value into v_value;
  return p_prefix || '-' || v_period || '-' || lpad(v_value::text, 4, '0');
end;
$$;

revoke execute on function public.next_doc_number(text, date) from anon, authenticated;

-- ---------------------------------------------------------------- Settings and catalogues

create table public.app_settings (
  id smallint primary key default 1 check (id = 1),
  resort_name text not null default 'Resort',
  approval_threshold bigint not null default 5000000 check (approval_threshold >= 0),
  updated_at timestamptz not null default now()
);

insert into public.app_settings (id) values (1);

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.money_accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  kind public.account_kind not null,
  bank_name text,
  account_no text,
  opening_balance bigint not null default 0,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  kind public.payment_kind not null,
  default_account_id uuid references public.money_accounts (id),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.income_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- Defaults a manager can rename later. No real bank details here.
insert into public.departments (code, name) values
  ('FO', 'Lễ tân'), ('HK', 'Buồng phòng'), ('FB', 'Nhà hàng'), ('BAR', 'Quầy bar'),
  ('SPA', 'Spa'), ('ENG', 'Kỹ thuật'), ('ADM', 'Hành chính'), ('SAL', 'Kinh doanh');

insert into public.money_accounts (name, kind, sort_order) values
  ('Quỹ tiền mặt lễ tân', 'cash', 1),
  ('Két chính', 'cash', 2),
  ('Tài khoản ngân hàng', 'bank', 3),
  ('Ví điện tử', 'ewallet', 4),
  ('OTA chờ thanh toán', 'clearing', 5);

insert into public.payment_methods (code, name, kind, default_account_id, sort_order)
select v.code, v.name, v.kind::public.payment_kind, a.id, v.sort_order
  from (values
    ('CASH', 'Tiền mặt', 'cash', 'Quỹ tiền mặt lễ tân', 1),
    ('BANK', 'Chuyển khoản', 'bank', 'Tài khoản ngân hàng', 2),
    ('CARD', 'Thẻ (POS)', 'card', 'Tài khoản ngân hàng', 3),
    ('EWALLET', 'Ví điện tử', 'ewallet', 'Ví điện tử', 4),
    ('OTA', 'OTA thu hộ', 'ota', 'OTA chờ thanh toán', 5)
  ) as v (code, name, kind, account, sort_order)
  join public.money_accounts a on a.name = v.account;

insert into public.income_categories (name, sort_order) values
  ('Tiền phòng', 1), ('Nhà hàng', 2), ('Quầy bar', 3), ('Spa', 4),
  ('Tour & hoạt động', 5), ('Khác', 6);

insert into public.expense_categories (name, sort_order) values
  ('Lương & bảo hiểm', 1), ('Thực phẩm', 2), ('Đồ uống', 3),
  ('Vật tư buồng phòng', 4), ('Điện, nước, gas', 5), ('Sửa chữa & bảo trì', 6),
  ('Marketing & hoa hồng OTA', 7), ('Văn phòng phẩm', 8), ('Thuế & phí', 9),
  ('Đầu tư tài sản', 10), ('Khác', 11);

-- ---------------------------------------------------------------- Invoices

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  issued_on date not null,
  guest_name text not null check (length(trim(guest_name)) > 0),
  booking_code text,
  note text,
  total bigint not null default 0 check (total >= 0),
  paid bigint not null default 0 check (paid >= 0),
  void_reason text,
  voided_at timestamptz,
  voided_by uuid references public.profiles (id),
  status public.invoice_status generated always as (
    case
      when voided_at is not null then 'void'::public.invoice_status
      when total > 0 and paid >= total then 'paid'::public.invoice_status
      when paid > 0 then 'partial'::public.invoice_status
      else 'unpaid'::public.invoice_status
    end
  ) stored,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id),
  updated_at timestamptz not null default now(),
  constraint invoices_paid_le_total check (paid <= total)
);

comment on column public.invoices.paid is
  'Sum of the non-cancelled incomes linked to this invoice. Kept by a trigger; never set by clients.';

create index invoices_issued_on_idx on public.invoices (issued_on desc);

create table public.invoice_lines (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  position smallint not null,
  kind public.invoice_line_kind not null,
  description text not null check (length(trim(description)) > 0),
  quantity numeric(12, 2) not null check (quantity > 0),
  unit_price bigint not null check (unit_price >= 0),
  -- A discount line subtracts from the total.
  amount bigint generated always as (
    round(quantity * unit_price)::bigint * (case when kind = 'discount' then -1 else 1 end)
  ) stored,
  unique (invoice_id, position)
);

create index invoice_lines_invoice_idx on public.invoice_lines (invoice_id);

-- ---------------------------------------------------------------- Incomes

create table public.incomes (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  income_date date not null,
  category_id uuid not null references public.income_categories (id),
  amount bigint not null check (amount > 0),
  payment_method_id uuid not null references public.payment_methods (id),
  account_id uuid not null references public.money_accounts (id),
  invoice_id uuid references public.invoices (id),
  description text not null check (length(trim(description)) > 0),
  void_reason text,
  voided_at timestamptz,
  voided_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id),
  updated_at timestamptz not null default now()
);

create index incomes_date_idx on public.incomes (income_date desc);
create index incomes_invoice_idx on public.incomes (invoice_id) where invoice_id is not null;

-- ---------------------------------------------------------------- Expenses

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  expense_date date not null,
  category_id uuid not null references public.expense_categories (id),
  department_id uuid not null references public.departments (id),
  supplier_name text,
  description text not null check (length(trim(description)) > 0),
  amount bigint not null check (amount > 0),
  status public.expense_status not null default 'draft',
  account_id uuid references public.money_accounts (id),
  payment_method_id uuid references public.payment_methods (id),
  approved_by uuid references public.profiles (id),
  approved_at timestamptz,
  reject_reason text,
  void_reason text,
  voided_at timestamptz,
  voided_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id),
  updated_at timestamptz not null default now(),
  constraint expenses_paid_needs_account
    check (status <> 'paid' or account_id is not null),
  constraint expenses_rejected_needs_reason
    check (status <> 'rejected' or length(trim(coalesce(reject_reason, ''))) > 0),
  constraint expenses_void_needs_reason
    check (status <> 'void' or length(trim(coalesce(void_reason, ''))) > 0)
);

create index expenses_date_idx on public.expenses (expense_date desc);
create index expenses_status_idx on public.expenses (status);

-- ---------------------------------------------------------------- Triggers: numbers and guards

create function public.assign_doc_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.number is null or new.number = '' then
    -- tg_argv: prefix, name of the date column (read through jsonb because
    -- the trigger is shared by tables with different columns).
    new.number := public.next_doc_number(
      tg_argv[0], (to_jsonb(new) ->> tg_argv[1])::date
    );
  end if;
  return new;
end;
$$;

create trigger invoices_number before insert on public.invoices
  for each row execute function public.assign_doc_number('HD', 'issued_on');
create trigger incomes_number before insert on public.incomes
  for each row execute function public.assign_doc_number('PT', 'income_date');
create trigger expenses_number before insert on public.expenses
  for each row execute function public.assign_doc_number('PC', 'expense_date');

-- Cancelling: setting void_reason stamps voided_at / voided_by. A cancelled
-- record can no longer change, and nobody can un-cancel one.
create function public.guard_money_document()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.voided_at is not null then
      raise exception 'Chứng từ % đã hủy, không sửa được.', old.number
        using errcode = 'P0001', hint = 'document_void';
    end if;
    new.number := old.number;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
  end if;

  if length(trim(coalesce(new.void_reason, ''))) > 0 then
    new.voided_at := now();
    new.voided_by := auth.uid();
  else
    new.void_reason := null;
    new.voided_at := null;
    new.voided_by := null;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create trigger invoices_guard before insert or update on public.invoices
  for each row execute function public.guard_money_document();
create trigger incomes_guard before insert or update on public.incomes
  for each row execute function public.guard_money_document();

-- An invoice with payments cannot be cancelled: cancel the payments first.
create function public.guard_invoice_void()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.voided_at is not null and old.voided_at is null and old.paid > 0 then
    raise exception 'Hóa đơn % đã thu tiền. Hãy hủy các khoản thu của hóa đơn trước.', old.number
      using errcode = 'P0001', hint = 'invoice_has_payments';
  end if;
  return new;
end;
$$;

create trigger invoices_guard_void before update on public.invoices
  for each row execute function public.guard_invoice_void();

-- A payment must belong to an invoice that is not cancelled.
create function public.guard_income_invoice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.invoice_id is not null and new.voided_at is null and exists (
    select 1 from public.invoices where id = new.invoice_id and voided_at is not null
  ) then
    raise exception 'Không thu tiền cho hóa đơn đã hủy.'
      using errcode = 'P0001', hint = 'invoice_void';
  end if;
  return new;
end;
$$;

create trigger incomes_guard_invoice before insert or update on public.incomes
  for each row execute function public.guard_income_invoice();

-- invoices.paid always equals the sum of its non-cancelled incomes. The
-- check constraint invoices_paid_le_total rejects an overpayment.
create function public.refresh_invoice_paid(p_invoice_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  with t as (
    select coalesce(sum(amount), 0)::bigint as paid
      from public.incomes
     where invoice_id = p_invoice_id and voided_at is null
  )
  update public.invoices i
     set paid = t.paid
    from t
   where i.id = p_invoice_id
     and i.voided_at is null
     and i.paid is distinct from t.paid
$$;

revoke execute on function public.refresh_invoice_paid(uuid) from anon, authenticated;

create function public.incomes_sync_invoice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op <> 'INSERT' and old.invoice_id is not null then
    perform public.refresh_invoice_paid(old.invoice_id);
  end if;
  if tg_op <> 'DELETE' and new.invoice_id is not null
     and (tg_op = 'INSERT' or new.invoice_id is distinct from old.invoice_id) then
    perform public.refresh_invoice_paid(new.invoice_id);
  end if;
  return null;
end;
$$;

create trigger incomes_sync_invoice after insert or update or delete on public.incomes
  for each row execute function public.incomes_sync_invoice();

-- Expenses: status workflow, approval threshold and cancelling.
create function public.guard_expense()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_threshold bigint;
begin
  if tg_op = 'UPDATE' then
    if old.status = 'void' then
      raise exception 'Khoản chi % đã hủy, không sửa được.', old.number
        using errcode = 'P0001', hint = 'document_void';
    end if;
    new.number := old.number;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
  end if;

  -- Cancelling.
  if length(trim(coalesce(new.void_reason, ''))) > 0 then
    new.status := 'void';
    new.voided_at := now();
    new.voided_by := auth.uid();
    new.updated_at := now();
    return new;
  end if;
  new.void_reason := null;
  new.voided_at := null;
  new.voided_by := null;

  if new.status <> 'rejected' then
    new.reject_reason := null;
  end if;

  -- Approval (FR-E04): moving to approved or paid records the approver. Only
  -- a manager may do that for an amount at or above the threshold; once
  -- approved, a later change of amount needs a new approval.
  if new.status in ('approved', 'paid') then
    if tg_op = 'UPDATE' and old.approved_at is not null and new.amount > old.amount then
      new.approved_at := null;
      new.approved_by := null;
    end if;
    if new.approved_at is null then
      select approval_threshold into v_threshold from public.app_settings where id = 1;
      if new.amount >= coalesce(v_threshold, 0) and not public.is_manager() then
        raise exception 'Khoản chi từ % ₫ trở lên phải được quản lý duyệt.', v_threshold
          using errcode = 'P0001', hint = 'needs_approval';
      end if;
      new.approved_at := now();
      new.approved_by := auth.uid();
    end if;
  else
    new.approved_at := null;
    new.approved_by := null;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create trigger expenses_guard before insert or update on public.expenses
  for each row execute function public.guard_expense();

-- ---------------------------------------------------------------- Saving an invoice with its lines

-- Saves the header and replaces the lines in one transaction, then sets the
-- total. Returns the invoice id. Manager only.
create function public.save_invoice(p_invoice jsonb, p_lines jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := nullif(p_invoice ->> 'id', '')::uuid;
  v_total bigint;
begin
  if not public.is_manager() then
    raise exception 'Chỉ quản lý mới được lập hoặc sửa hóa đơn.'
      using errcode = '42501';
  end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'Hóa đơn cần ít nhất một dòng.'
      using errcode = 'P0001', hint = 'invoice_no_lines';
  end if;

  if v_id is null then
    insert into public.invoices (issued_on, guest_name, booking_code, note)
    values (
      (p_invoice ->> 'issued_on')::date,
      p_invoice ->> 'guest_name',
      nullif(trim(p_invoice ->> 'booking_code'), ''),
      nullif(trim(p_invoice ->> 'note'), '')
    )
    returning id into v_id;
  else
    update public.invoices
       set issued_on = (p_invoice ->> 'issued_on')::date,
           guest_name = p_invoice ->> 'guest_name',
           booking_code = nullif(trim(p_invoice ->> 'booking_code'), ''),
           note = nullif(trim(p_invoice ->> 'note'), '')
     where id = v_id;
    if not found then
      raise exception 'Không tìm thấy hóa đơn.' using errcode = 'P0002';
    end if;
    delete from public.invoice_lines where invoice_id = v_id;
  end if;

  insert into public.invoice_lines (invoice_id, position, kind, description, quantity, unit_price)
  select v_id,
         l.ordinality::smallint,
         (l.value ->> 'kind')::public.invoice_line_kind,
         l.value ->> 'description',
         (l.value ->> 'quantity')::numeric,
         (l.value ->> 'unit_price')::bigint
    from jsonb_array_elements(p_lines) with ordinality as l;

  select coalesce(sum(amount), 0) into v_total
    from public.invoice_lines where invoice_id = v_id;
  if v_total <= 0 then
    raise exception 'Tổng hóa đơn phải lớn hơn 0.'
      using errcode = 'P0001', hint = 'invoice_total_not_positive';
  end if;

  -- Fails with invoices_paid_le_total if the new total is below what is already paid.
  update public.invoices set total = v_total where id = v_id;
  return v_id;
end;
$$;

revoke execute on function public.save_invoice(jsonb, jsonb) from anon;

-- ---------------------------------------------------------------- Audit log

create table public.audit_log (
  id bigint generated always as identity primary key,
  table_name text not null,
  row_id uuid not null,
  action text not null check (action in ('insert', 'update', 'void', 'delete')),
  old_data jsonb,
  new_data jsonb,
  actor uuid,
  at timestamptz not null default now()
);

create index audit_log_row_idx on public.audit_log (table_name, row_id, at desc);

create function public.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_action text := lower(tg_op);
begin
  if tg_op = 'UPDATE' then
    if to_jsonb(old) = to_jsonb(new) then
      return null;
    end if;
    if (to_jsonb(new) ->> 'voided_at') is not null and (to_jsonb(old) ->> 'voided_at') is null then
      v_action := 'void';
    end if;
  end if;
  insert into public.audit_log (table_name, row_id, action, old_data, new_data, actor)
  values (
    tg_table_name,
    coalesce((to_jsonb(new) ->> 'id'), (to_jsonb(old) ->> 'id'))::uuid,
    v_action,
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end,
    auth.uid()
  );
  return null;
end;
$$;

create trigger invoices_audit after insert or update or delete on public.invoices
  for each row execute function public.audit_row();
create trigger incomes_audit after insert or update or delete on public.incomes
  for each row execute function public.audit_row();
create trigger expenses_audit after insert or update or delete on public.expenses
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------- Reporting views

-- One row per money movement that counts in reports: non-cancelled incomes
-- and paid expenses. Every total, chart and balance reads from here.
create view public.finance_entries
with (security_invoker = true) as
select i.id,
       'income'::text as kind,
       i.number,
       i.income_date as entry_date,
       i.amount,
       c.name as category,
       null::text as department,
       pm.name as payment_method,
       i.account_id,
       a.name as account,
       i.description
  from public.incomes i
  join public.income_categories c on c.id = i.category_id
  join public.payment_methods pm on pm.id = i.payment_method_id
  join public.money_accounts a on a.id = i.account_id
 where i.voided_at is null
union all
select e.id,
       'expense'::text,
       e.number,
       e.expense_date,
       e.amount,
       c.name,
       d.name,
       pm.name,
       e.account_id,
       a.name,
       e.description
  from public.expenses e
  join public.expense_categories c on c.id = e.category_id
  join public.departments d on d.id = e.department_id
  join public.money_accounts a on a.id = e.account_id
  left join public.payment_methods pm on pm.id = e.payment_method_id
 where e.status = 'paid';

-- Balance = opening balance + incomes − paid expenses (transfers come with
-- the account_transfers migration).
create view public.money_account_balances
with (security_invoker = true) as
select a.id,
       a.name,
       a.kind,
       a.bank_name,
       a.account_no,
       a.opening_balance,
       a.is_active,
       a.sort_order,
       coalesce(sum(f.amount) filter (where f.kind = 'income'), 0)::bigint as total_in,
       coalesce(sum(f.amount) filter (where f.kind = 'expense'), 0)::bigint as total_out,
       (a.opening_balance
         + coalesce(sum(f.amount) filter (where f.kind = 'income'), 0)
         - coalesce(sum(f.amount) filter (where f.kind = 'expense'), 0))::bigint as balance
  from public.money_accounts a
  left join public.finance_entries f on f.account_id = a.id
 group by a.id;

-- ---------------------------------------------------------------- Row level security

alter table public.app_settings enable row level security;
alter table public.departments enable row level security;
alter table public.money_accounts enable row level security;
alter table public.payment_methods enable row level security;
alter table public.income_categories enable row level security;
alter table public.expense_categories enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_lines enable row level security;
alter table public.incomes enable row level security;
alter table public.expenses enable row level security;
alter table public.audit_log enable row level security;

-- Settings and catalogues: all staff read, managers write.
create policy "Staff read settings" on public.app_settings
  for select to authenticated using ((select public.is_staff()));
create policy "Managers update settings" on public.app_settings
  for update to authenticated
  using ((select public.is_manager())) with check ((select public.is_manager()));

do $$
declare
  t text;
begin
  foreach t in array array['departments', 'money_accounts', 'payment_methods',
                           'income_categories', 'expense_categories'] loop
    execute format(
      'create policy "Staff read %1$s" on public.%1$I for select to authenticated using ((select public.is_staff()))', t);
    execute format(
      'create policy "Managers insert %1$s" on public.%1$I for insert to authenticated with check ((select public.is_manager()))', t);
    execute format(
      'create policy "Managers update %1$s" on public.%1$I for update to authenticated using ((select public.is_manager())) with check ((select public.is_manager()))', t);
  end loop;
end;
$$;

-- Money documents: receptionists and managers read; managers insert and
-- update. No delete policy: documents are cancelled, never deleted.
do $$
declare
  t text;
begin
  foreach t in array array['invoices', 'incomes', 'expenses'] loop
    execute format(
      'create policy "Finance staff read %1$s" on public.%1$I for select to authenticated using ((select public.can_read_finance()))', t);
    execute format(
      'create policy "Managers insert %1$s" on public.%1$I for insert to authenticated with check ((select public.is_manager()))', t);
    execute format(
      'create policy "Managers update %1$s" on public.%1$I for update to authenticated using ((select public.is_manager())) with check ((select public.is_manager()))', t);
  end loop;
end;
$$;

-- Invoice lines are read with their invoice and written only by save_invoice().
create policy "Finance staff read invoice lines" on public.invoice_lines
  for select to authenticated using ((select public.can_read_finance()));

create policy "Managers read audit log" on public.audit_log
  for select to authenticated using ((select public.is_manager()));

grant select on public.finance_entries, public.money_account_balances to authenticated;
revoke all on public.finance_entries, public.money_account_balances from anon;
