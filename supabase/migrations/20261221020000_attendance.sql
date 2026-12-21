-- Attendance (FR-H01 to FR-H05, FR-H08 to FR-H10, ADR 0016). Only managers read and write.
--
-- Rules kept by the database:
--   * An employee is not an account: there is no link to profiles.
--   * One row per person and day. No row means "not marked yet", never "absent".
--   * Days change only through save_attendance(): all changes or none, never in a
--     closed month, and never over a change that the caller has not seen.
--   * Work and overtime are not recorded for a day that is still to come.

create type public.attendance_category as enum
  ('work', 'paid_leave', 'holiday', 'rest', 'sick', 'unpaid', 'absent');
create type public.overtime_kind as enum ('normal', 'rest_day', 'holiday');

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  -- "NV001"; numbered by the trigger below when left empty.
  code text not null default '' check (length(code) <= 20),
  full_name text not null check (length(trim(full_name)) between 1 and 200),
  department_id uuid not null references public.departments (id),
  job_title text check (length(job_title) <= 100),
  phone text check (length(phone) <= 30),
  start_date date not null,
  end_date date,
  -- 0 is Sunday, as in extract(dow) and in JavaScript.
  usual_day_off smallint check (usual_day_off between 0 and 6),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint employees_dates_in_order check (end_date >= start_date)
);
create unique index employees_code_key on public.employees (upper(code));

create table public.attendance_codes (
  id uuid primary key default gen_random_uuid(),
  -- "+" starts the overtime in "X+2".
  code text not null check (code ~ '^[^\s+]{1,6}$' and code = upper(code)),
  name text not null check (length(trim(name)) between 1 and 60),
  category public.attendance_category not null,
  work_days numeric(3, 2) not null check (work_days between 0 and 1),
  paid_days numeric(3, 2) not null check (paid_days between 0 and 1),
  sort_order integer not null default 100,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint attendance_codes_values check (
    paid_days >= work_days and (category = 'work') = (work_days > 0)
  )
);
create unique index attendance_codes_code_key on public.attendance_codes (code);

insert into public.attendance_codes (code, name, category, work_days, paid_days, sort_order) values
  ('X', 'Đủ công', 'work', 1, 1, 10),
  ('X/2', 'Nửa công', 'work', 0.5, 0.5, 20),
  ('P', 'Nghỉ phép năm', 'paid_leave', 0, 1, 30),
  ('OFF', 'Nghỉ tuần', 'rest', 0, 0, 40),
  ('X/P', 'Nửa công, nửa phép', 'work', 0.5, 1, 50),
  ('CT', 'Công tác', 'work', 1, 1, 60),
  ('L', 'Nghỉ lễ', 'holiday', 0, 1, 70),
  ('NB', 'Nghỉ bù', 'rest', 0, 0, 80),
  ('O', 'Nghỉ ốm', 'sick', 0, 0, 90),
  ('K', 'Nghỉ không lương', 'unpaid', 0, 0, 100),
  ('KP', 'Vắng không phép', 'absent', 0, 0, 110);

create table public.holidays (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  name text not null check (length(trim(name)) between 1 and 100),
  created_at timestamptz not null default now()
);
create unique index holidays_day_key on public.holidays (day);

-- Never used twice, also not after a day was cleared and marked again.
create sequence public.attendance_version_seq;

create table public.attendance_days (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id),
  work_date date not null,
  code_id uuid not null references public.attendance_codes (id),
  overtime_minutes integer not null default 0 check (overtime_minutes between 0 and 1440),
  overtime_kind public.overtime_kind,
  time_in time,
  -- Earlier than time_in: the shift ended on the next day.
  time_out time,
  note text check (length(note) <= 500),
  version bigint not null default nextval('public.attendance_version_seq'),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references public.profiles (id),
  constraint attendance_days_one_per_day unique (employee_id, work_date),
  constraint attendance_days_overtime_kind check (
    (overtime_minutes > 0) = (overtime_kind is not null)
  )
);
create index attendance_days_date_idx on public.attendance_days (work_date);
create index attendance_days_code_idx on public.attendance_days (code_id);

create table public.attendance_periods (
  id uuid primary key default gen_random_uuid(),
  month date not null check (extract(day from month) = 1),
  closed_at timestamptz,
  closed_by uuid references public.profiles (id),
  closed_by_name text,
  -- The employees as they were when the month was closed.
  people jsonb,
  reopened_at timestamptz,
  reopen_reason text
);
create unique index attendance_periods_month_key on public.attendance_periods (month);

-- ---------------------------------------------------------------- Checks

create function public.guard_employee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date;
begin
  new.full_name := trim(new.full_name);
  new.code := upper(trim(new.code));
  if new.code = '' then
    if tg_op = 'UPDATE' then
      new.code := old.code;
    else
      -- Two new employees at once must not get the same number.
      perform pg_advisory_xact_lock(hashtext('employees_code'));
      select 'NV' || case when n < 1000 then lpad(n::text, 3, '0') else n::text end
        into new.code
        from (select coalesce(max(substring(code from 3)::integer), 0) + 1 as n
                from public.employees where code ~ '^NV\d{1,6}$') next;
    end if;
  end if;
  if tg_op = 'UPDATE' then
    new.updated_at := now();
    select work_date into v_day from public.attendance_days
     where employee_id = new.id
       and (work_date < new.start_date or work_date > new.end_date)
     order by work_date limit 1;
    if v_day is not null then
      raise exception '% đã được chấm công ngày %, nằm ngoài thời gian làm việc này. Xóa công ngày đó trước.',
        new.full_name, to_char(v_day, 'DD/MM/YYYY')
        using errcode = 'P0001', hint = 'employee_dates';
    end if;
  end if;
  return new;
end;
$$;
create trigger employees_guard before insert or update on public.employees
  for each row execute function public.guard_employee();

-- What a used symbol is worth never changes, or closed months would change with it.
create function public.guard_attendance_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.category, new.work_days, new.paid_days)
      is distinct from (old.category, old.work_days, old.paid_days)
    and exists (select 1 from public.attendance_days where code_id = new.id)
  then
    raise exception 'Ký hiệu % đã dùng để chấm công nên không đổi cách tính được. Hãy thêm ký hiệu mới.', old.code
      using errcode = 'P0001', hint = 'code_in_use';
  end if;
  return new;
end;
$$;
create trigger attendance_codes_guard before update on public.attendance_codes
  for each row execute function public.guard_attendance_code();

create function public.guard_attendance_day()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person public.employees;
  v_category public.attendance_category;
begin
  -- Shared lock: the dates of the employee cannot change under this check.
  select * into v_person from public.employees where id = new.employee_id for share;
  if new.work_date < v_person.start_date or new.work_date > v_person.end_date then
    raise exception '% không làm việc ngày %.',
      v_person.full_name, to_char(new.work_date, 'DD/MM/YYYY')
      using errcode = 'P0001', hint = 'not_employed';
  end if;
  select category into v_category from public.attendance_codes where id = new.code_id;
  if new.work_date > (now() at time zone 'Asia/Ho_Chi_Minh')::date
    and (v_category = 'work' or new.overtime_minutes > 0)
  then
    raise exception 'Ngày % chưa tới nên chỉ ghi được ngày nghỉ.',
      to_char(new.work_date, 'DD/MM/YYYY')
      using errcode = 'P0001', hint = 'future_day';
  end if;
  new.version := nextval('public.attendance_version_seq');
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;
create trigger attendance_days_guard before insert or update on public.attendance_days
  for each row execute function public.guard_attendance_day();

revoke execute on function public.guard_employee() from public, anon, authenticated;
revoke execute on function public.guard_attendance_code() from public, anon, authenticated;
revoke execute on function public.guard_attendance_day() from public, anon, authenticated;

create trigger employees_audit after insert or update or delete on public.employees
  for each row execute function public.audit_row();
create trigger attendance_codes_audit after insert or update or delete on public.attendance_codes
  for each row execute function public.audit_row();
create trigger holidays_audit after insert or update or delete on public.holidays
  for each row execute function public.audit_row();
create trigger attendance_days_audit after insert or update or delete on public.attendance_days
  for each row execute function public.audit_row();
create trigger attendance_periods_audit after update on public.attendance_periods
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------- Reading

-- A month as one value: as rows it would pass the limit of 1000 per answer.
--   days: {"<employee>": [[day, code, overtime, kind, in, out, note, version], ...]}
create function public.attendance_month(p_month date)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'closed_at', p.closed_at,
    'closed_by_name', p.closed_by_name,
    'people', p.people,
    'reopened_at', p.reopened_at,
    'reopen_reason', p.reopen_reason,
    'days', coalesce((
      select jsonb_object_agg(d.employee_id, d.days)
        from (
          select employee_id,
                 jsonb_agg(jsonb_build_array(
                   extract(day from work_date)::integer, code_id, overtime_minutes,
                   overtime_kind, to_char(time_in, 'HH24:MI'), to_char(time_out, 'HH24:MI'),
                   note, version
                 ) order by work_date) as days
            from public.attendance_days
           where work_date >= m.first_day and work_date < m.first_day + interval '1 month'
           group by employee_id
        ) d
    ), '{}'::jsonb)
  )
    from (select date_trunc('month', p_month)::date as first_day) m
    left join public.attendance_periods p on p.month = m.first_day
$$;

-- ---------------------------------------------------------------- Writing

-- The row of a month, locked until the end of the transaction, so that
-- saving and closing wait for each other.
create function public.lock_attendance_month(p_month date)
returns public.attendance_periods
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period public.attendance_periods;
begin
  if not public.is_manager() then
    raise exception 'Chỉ quản lý được chấm công.' using errcode = '42501';
  end if;
  insert into public.attendance_periods (month)
  values (date_trunc('month', p_month)::date)
  on conflict (month) do nothing;
  select * into v_period from public.attendance_periods
   where month = date_trunc('month', p_month)::date for update;
  return v_period;
end;
$$;

-- p_changes: [{"employee_id", "work_date", "version", "code_id", "overtime_minutes",
--   "overtime_kind", "time_in", "time_out", "note"}]. "version" is the one on the
-- screen, 0 for an unmarked day; "code_id" null clears the day. Returns
-- {"saved": n}, or {"conflicts": n} with nothing saved when somebody else changed one
-- of the days. A day that already is as asked is fine, so sending twice is safe.
create function public.save_attendance(p_month date, p_changes jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period public.attendance_periods;
  v_total integer;
  v_conflicts integer;
begin
  v_period := public.lock_attendance_month(p_month);
  if v_period.closed_at is not null then
    raise exception 'Tháng % đã chốt công nên không sửa được. Mở lại tháng trước rồi mới sửa.',
      to_char(v_period.month, 'MM/YYYY')
      using errcode = 'P0001', hint = 'month_closed';
  end if;
  if jsonb_typeof(p_changes) is distinct from 'array'
    or jsonb_array_length(p_changes) not between 1 and 10000
  then
    raise exception 'Không có thay đổi hợp lệ để lưu.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_changes) as c(work_date date)
     where c.work_date is null
        or date_trunc('month', c.work_date)::date <> v_period.month
  ) then
    raise exception 'Có ngày không thuộc tháng %.', to_char(v_period.month, 'MM/YYYY')
      using errcode = 'P0001';
  end if;

  select count(*),
         count(*) filter (
           where coalesce(d.version, 0) <> coalesce(c.version, 0)
             and (d.code_id, coalesce(d.overtime_minutes, 0), d.overtime_kind,
                  d.time_in, d.time_out, d.note)
                 is distinct from
                 (c.code_id, coalesce(c.overtime_minutes, 0), c.overtime_kind,
                  c.time_in, c.time_out, c.note)
         )
    into v_total, v_conflicts
    from jsonb_to_recordset(p_changes) as c(
      employee_id uuid, work_date date, version bigint, code_id uuid,
      overtime_minutes integer, overtime_kind public.overtime_kind,
      time_in time, time_out time, note text)
    left join public.attendance_days d
      on d.employee_id = c.employee_id and d.work_date = c.work_date;
  if v_conflicts > 0 then
    return jsonb_build_object('conflicts', v_conflicts);
  end if;

  delete from public.attendance_days d
   using jsonb_to_recordset(p_changes) as c(employee_id uuid, work_date date, code_id uuid)
   where c.code_id is null
     and d.employee_id = c.employee_id and d.work_date = c.work_date;

  insert into public.attendance_days as d
    (employee_id, work_date, code_id, overtime_minutes, overtime_kind, time_in, time_out, note)
  select c.employee_id, c.work_date, c.code_id, coalesce(c.overtime_minutes, 0),
         c.overtime_kind, c.time_in, c.time_out, c.note
    from jsonb_to_recordset(p_changes) as c(
      employee_id uuid, work_date date, code_id uuid,
      overtime_minutes integer, overtime_kind public.overtime_kind,
      time_in time, time_out time, note text)
   where c.code_id is not null
  on conflict (employee_id, work_date) do update
    set code_id = excluded.code_id,
        overtime_minutes = excluded.overtime_minutes,
        overtime_kind = excluded.overtime_kind,
        time_in = excluded.time_in,
        time_out = excluded.time_out,
        note = excluded.note
    where (d.code_id, d.overtime_minutes, d.overtime_kind, d.time_in, d.time_out, d.note)
      is distinct from
      (excluded.code_id, excluded.overtime_minutes, excluded.overtime_kind,
       excluded.time_in, excluded.time_out, excluded.note);
  return jsonb_build_object('saved', v_total);
end;
$$;

-- Closes a month (FR-H08) once every day of every employee is marked.
create function public.close_attendance(p_month date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period public.attendance_periods;
  v_last date;
  v_missing integer;
  v_people jsonb;
begin
  v_period := public.lock_attendance_month(p_month);
  if v_period.closed_at is not null then
    return;
  end if;
  v_last := (v_period.month + interval '1 month' - interval '1 day')::date;
  if v_last > (now() at time zone 'Asia/Ho_Chi_Minh')::date then
    raise exception 'Tháng % chưa hết nên chưa chốt được.', to_char(v_period.month, 'MM/YYYY')
      using errcode = 'P0001', hint = 'month_not_over';
  end if;

  select jsonb_agg(jsonb_build_object(
           'id', e.id, 'code', e.code, 'full_name', e.full_name,
           'department_id', e.department_id, 'department', dep.name,
           'job_title', e.job_title, 'phone', e.phone, 'start_date', e.start_date,
           'end_date', e.end_date, 'usual_day_off', e.usual_day_off
         ) order by e.code)
    into v_people
    from public.employees e
    join public.departments dep on dep.id = e.department_id
   where e.start_date <= v_last and (e.end_date is null or e.end_date >= v_period.month);
  if v_people is null then
    raise exception 'Tháng này chưa có nhân viên nào.' using errcode = 'P0001';
  end if;

  select count(*) into v_missing
    from public.employees e
    cross join generate_series(v_period.month, v_last, interval '1 day') as g(day)
   where g.day >= e.start_date and (e.end_date is null or g.day <= e.end_date)
     and not exists (
       select 1 from public.attendance_days d
        where d.employee_id = e.id and d.work_date = g.day::date
     );
  if v_missing > 0 then
    raise exception 'Còn % ngày công chưa chấm. Chấm đủ rồi mới chốt được.', v_missing
      using errcode = 'P0001', hint = 'days_missing';
  end if;

  update public.attendance_periods
     set closed_at = now(),
         closed_by = auth.uid(),
         closed_by_name = (select coalesce(nullif(trim(full_name), ''), email)
                             from public.profiles where id = auth.uid()),
         people = v_people,
         reopened_at = null,
         reopen_reason = null
   where id = v_period.id;
end;
$$;

create function public.reopen_attendance(p_month date, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period public.attendance_periods;
begin
  v_period := public.lock_attendance_month(p_month);
  if v_period.closed_at is null then
    return;
  end if;
  if length(trim(coalesce(p_reason, ''))) = 0 then
    raise exception 'Ghi lý do mở lại tháng.' using errcode = 'P0001';
  end if;
  update public.attendance_periods
     set closed_at = null, closed_by = null, closed_by_name = null, people = null,
         reopened_at = now(), reopen_reason = left(trim(p_reason), 500)
   where id = v_period.id;
end;
$$;

revoke execute on function public.lock_attendance_month(date) from public, anon, authenticated;
revoke execute on function public.attendance_month(date) from public, anon;
revoke execute on function public.save_attendance(date, jsonb) from public, anon;
revoke execute on function public.close_attendance(date) from public, anon;
revoke execute on function public.reopen_attendance(date, text) from public, anon;
grant execute on function public.attendance_month(date) to authenticated, service_role;
grant execute on function public.save_attendance(date, jsonb) to authenticated;
grant execute on function public.close_attendance(date) to authenticated;
grant execute on function public.reopen_attendance(date, text) to authenticated;

-- ---------------------------------------------------------------- Access

alter table public.employees enable row level security;
alter table public.attendance_codes enable row level security;
alter table public.holidays enable row level security;
alter table public.attendance_days enable row level security;
alter table public.attendance_periods enable row level security;

create policy "Managers keep employees" on public.employees
  for all to authenticated
  using ((select public.is_manager())) with check ((select public.is_manager()));
create policy "Managers keep attendance codes" on public.attendance_codes
  for all to authenticated
  using ((select public.is_manager())) with check ((select public.is_manager()));
create policy "Managers keep holidays" on public.holidays
  for all to authenticated
  using ((select public.is_manager())) with check ((select public.is_manager()));
create policy "Managers read attendance" on public.attendance_days
  for select to authenticated using ((select public.is_manager()));
create policy "Managers read attendance periods" on public.attendance_periods
  for select to authenticated using ((select public.is_manager()));

revoke all on public.employees, public.attendance_codes, public.holidays,
  public.attendance_days, public.attendance_periods from anon, authenticated;
revoke all on sequence public.attendance_version_seq from anon, authenticated;
grant select, insert, update, delete on public.employees, public.attendance_codes,
  public.holidays to authenticated;
-- Days and periods are written by the functions above only.
grant select on public.attendance_days, public.attendance_periods to authenticated;
grant all on public.employees, public.attendance_codes, public.holidays,
  public.attendance_days, public.attendance_periods to service_role;
