-- What a director may do (FR-A09, ADR 0019): read everything the console shows,
-- decide on purchase requests, and write nothing else.
--
-- Every other write already asks is_manager(), which stays false for a director.

-- ------------------------------------------------------------------ Reading

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    public.current_user_role() in ('receptionist', 'housekeeping', 'manager', 'director'),
    false
  )
$$;

create or replace function public.can_read_finance()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    public.current_user_role() in ('receptionist', 'manager', 'director'),
    false
  )
$$;

-- Accounts, employees, attendance and pay.
create function public.can_read_people()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_user_role() in ('manager', 'director'), false)
$$;

create policy "Directors read all profiles" on public.profiles
  for select to authenticated using ((select public.can_read_people()));

do $$
declare
  t text;
begin
  foreach t in array array['employees', 'attendance_codes', 'holidays',
                           'attendance_days', 'attendance_periods',
                           'payroll_rules', 'employee_pay'] loop
    execute format(
      'create policy "Directors read %1$s" on public.%1$I for select to authenticated using ((select public.can_read_people()))', t);
  end loop;
end;
$$;

-- -------------------------------------------------------- Purchase requests

-- Until now is_staff() also meant "may write a request". A director may not.
create function public.can_request_purchases()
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

create function public.can_approve_purchases()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_user_role() in ('manager', 'director'), false)
$$;

revoke execute on function public.can_read_people(), public.can_request_purchases(),
  public.can_approve_purchases() from public, anon;
grant execute on function public.can_read_people(), public.can_request_purchases(),
  public.can_approve_purchases() to authenticated, service_role;

drop policy "Staff add their own purchase requests" on public.purchase_requests;
create policy "Staff add their own purchase requests" on public.purchase_requests
  for insert to authenticated
  with check ((select public.can_request_purchases()) and created_by = (select auth.uid()));

-- A policy cannot tell which columns change: the trigger below keeps a director
-- away from the content.
drop policy "Requester or manager changes purchase requests" on public.purchase_requests;
create policy "Requester or approver changes purchase requests" on public.purchase_requests
  for update to authenticated
  using ((select public.can_approve_purchases())
         or ((select public.can_request_purchases()) and created_by = (select auth.uid())))
  with check ((select public.can_approve_purchases())
         or ((select public.can_request_purchases()) and created_by = (select auth.uid())));

drop policy "Requester or manager deletes purchase requests" on public.purchase_requests;
create policy "Requester or manager deletes purchase requests" on public.purchase_requests
  for delete to authenticated
  using ((select public.is_manager())
         or ((select public.can_request_purchases()) and created_by = (select auth.uid())
             and status <> 'approved'));

-- As before, except who may change the content and who may decide.
create or replace function public.guard_purchase_request()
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
      if public.current_user_role() = 'director' then
        raise exception 'Giám đốc chỉ duyệt hoặc từ chối, không sửa nội dung đề xuất.'
          using errcode = '42501';
      end if;
      if old.status = 'approved' then
        raise exception 'Đề xuất % đã duyệt nên không sửa được. Quản lý bỏ duyệt trước rồi mới sửa.', old.number
          using errcode = 'P0001', hint = 'already_approved';
      end if;
      -- What is new has not been looked at, whoever wrote it.
      new.status := 'pending';
    end if;

    if new.status <> old.status
      and not (old.status = 'rejected' and new.status = 'pending')
      and not public.can_approve_purchases()
    then
      raise exception 'Chỉ quản lý hoặc giám đốc được duyệt, từ chối đề xuất.'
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
