-- Pay from attendance (FR-H11 to FR-H15, ADR 0017). Only managers read and write.
--
-- Rules kept by the database:
--   * Rules and salaries hold from a month on, until the next change. A new salary
--     never touches the months before it.
--   * Closing a month keeps a copy of the rules and salaries of that time.
--   * Amounts are never stored: they are worked out from the days, the rules and the salary.

-- The three departments of the resort's own timesheet; "Nhà hàng" is there already.
insert into public.departments (code, name) values
  ('GARDEN', 'Vườn'),
  ('SHRIMP', 'Ao tôm')
on conflict do nothing;

-- Days off are chosen freely within a number per month, not fixed to a weekday.
update public.attendance_codes set name = 'Ngày nghỉ'
 where code = 'OFF' and name = 'Nghỉ tuần';

create table public.payroll_rules (
  id uuid primary key default gen_random_uuid(),
  from_month date not null check (extract(day from from_month) = 1),
  -- Days off per month that are paid. The employee chooses which days.
  days_off numeric(3, 1) not null check (days_off between 0 and 31),
  hours_per_day numeric(3, 1) not null check (hours_per_day between 1 and 24),
  -- Overtime pay per hour = hourly pay times this.
  ot_normal numeric(4, 2) not null check (ot_normal between 0 and 10),
  ot_rest_day numeric(4, 2) not null check (ot_rest_day between 0 and 10),
  ot_holiday numeric(4, 2) not null check (ot_holiday between 0 and 10),
  -- Extra pay for a paid day off that was not taken, times the daily pay; 0 is none.
  unused_day_off_rate numeric(4, 2) not null check (unused_day_off_rate between 0 and 10),
  created_at timestamptz not null default now()
);
create unique index payroll_rules_month_key on public.payroll_rules (from_month);

create table public.employee_pay (
  id uuid primary key default gen_random_uuid(),
  -- An employee can be deleted only without attendance; their pay goes with them.
  employee_id uuid not null references public.employees (id) on delete cascade,
  from_month date not null check (extract(day from from_month) = 1),
  -- VND for a full month.
  monthly_salary bigint not null check (monthly_salary between 0 and 1000000000),
  -- Another number of paid days off than the rules give; null follows the rules.
  days_off numeric(3, 1) check (days_off between 0 and 31),
  created_at timestamptz not null default now()
);
create unique index employee_pay_month_key on public.employee_pay (employee_id, from_month);

create trigger payroll_rules_audit after insert or update or delete on public.payroll_rules
  for each row execute function public.audit_row();
create trigger employee_pay_audit after insert or update or delete on public.employee_pay
  for each row execute function public.audit_row();

-- The rules and salaries of a closed month, as they were when it was closed.
alter table public.attendance_periods add column payroll jsonb;

-- What holds in a month now: {"rules": {...} | null, "pay": {"<employee>": {...}}}
create function public.payroll_terms(p_month date)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'rules', (
      select to_jsonb(r) - 'id' - 'created_at'
        from public.payroll_rules r
       where r.from_month <= date_trunc('month', p_month)::date
       order by r.from_month desc
       limit 1
    ),
    'pay', coalesce((
      select jsonb_object_agg(p.employee_id, jsonb_build_object(
               'salary', p.monthly_salary, 'days_off', p.days_off, 'from_month', p.from_month))
        from (
          select distinct on (employee_id) employee_id, monthly_salary, days_off, from_month
            from public.employee_pay
           where from_month <= date_trunc('month', p_month)::date
           order by employee_id, from_month desc
        ) p
    ), '{}'::jsonb)
  )
$$;

-- The same for the screens: of a closed month, what was kept.
create function public.payroll_month(p_month date)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select payroll from public.attendance_periods
      where month = date_trunc('month', p_month)::date and closed_at is not null),
    public.payroll_terms(p_month))
$$;

-- Keeps the copy with the closing itself, whatever closes or opens the month.
create function public.keep_payroll_of_closed_month()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.closed_at is null then
    new.payroll := null;
  elsif old.closed_at is null then
    new.payroll := public.payroll_terms(new.month);
  end if;
  return new;
end;
$$;
create trigger attendance_periods_payroll before update on public.attendance_periods
  for each row execute function public.keep_payroll_of_closed_month();

revoke execute on function public.keep_payroll_of_closed_month() from public, anon, authenticated;
revoke execute on function public.payroll_terms(date) from public, anon;
revoke execute on function public.payroll_month(date) from public, anon;
grant execute on function public.payroll_terms(date) to authenticated, service_role;
grant execute on function public.payroll_month(date) to authenticated, service_role;

alter table public.payroll_rules enable row level security;
alter table public.employee_pay enable row level security;
create policy "Managers keep payroll rules" on public.payroll_rules
  for all to authenticated
  using ((select public.is_manager())) with check ((select public.is_manager()));
create policy "Managers keep employee pay" on public.employee_pay
  for all to authenticated
  using ((select public.is_manager())) with check ((select public.is_manager()));
revoke all on public.payroll_rules, public.employee_pay from anon, authenticated;
grant select, insert, update on public.payroll_rules, public.employee_pay to authenticated;
grant all on public.payroll_rules, public.employee_pay to service_role;
