-- One session a day is paid by the session, and days off that were not taken are time off
-- in lieu ("nghỉ bù") for the next month only (FR-H17, FR-H19 changed, ADR 0017).
--
--   * `half_day` stands beside `daily_wage`, which is then the amount for one session. As
--     with a day's wage, only what was worked is paid unless `days_off` says otherwise.
--   * A month brings its own days off that nobody took into the next one, never those that
--     were brought into it: they do not add up.

alter table public.employee_pay drop constraint employee_pay_half_day_salary;

-- Until now they had a salary written as for whole days. A session becomes what it was
-- worth in a month of 30 days.
update public.employee_pay
   set daily_wage = round(monthly_salary / 60.0),
       monthly_salary = null,
       days_off = nullif(days_off, 0)
 where half_day and monthly_salary is not null;

alter table public.employee_pay
  add constraint employee_pay_half_day_wage check (not half_day or daily_wage is not null);

comment on column public.employee_pay.daily_wage is
  'VND for a day of work, half of it for half a day; with half_day, for one session';
comment on column public.employee_pay.half_day is
  'Works one session a day (half a day) and is paid by the session';

-- Rules and pay that hold in a month now:
--   {"rules": {...} | null, "pay": {"<employee>": {...}}}
create function public.payroll_rates(p_month date)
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
               'salary', p.monthly_salary, 'daily_wage', p.daily_wage, 'half_day', p.half_day,
               'days_off', p.days_off, 'from_month', p.from_month))
        from (
          select distinct on (employee_id)
                 employee_id, monthly_salary, daily_wage, half_day, days_off, from_month
            from public.employee_pay
           where from_month <= date_trunc('month', p_month)::date
           order by employee_id, from_month desc
        ) p
    ), '{}'::jsonb)
  )
$$;
revoke execute on function public.payroll_rates(date) from public, anon;
grant execute on function public.payroll_rates(date) to authenticated, service_role;

-- Days off each person brings into a month: {"<employee>": days}, only those above 0. They
-- are what the month before gave and was not taken, once it is marked to its last day, for
-- people who were here all of it. The same sums as `saved` of payrollOf().
create or replace function public.days_off_carried(p_month date)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with month as (
    select (date_trunc('month', p_month) - interval '1 month')::date as first,
           (date_trunc('month', p_month) - interval '1 day')::date as last
  ), held as materialized (
    -- Of a closed month: as they were at closing.
    select month.first, month.last,
           coalesce(
             (select p.payroll from public.attendance_periods p
               where p.month = month.first and p.closed_at is not null),
             public.payroll_rates(month.first)) as terms
      from month
  ), person as (
    select e.id, held.first, held.last, own.of_day,
           own.of_day * coalesce(own.days_off,
             (held.terms #>> '{rules,days_off}')::numeric) as allowed
      from held
      join public.employees e
        on e.start_date <= held.first and coalesce(e.end_date >= held.last, true)
      cross join lateral (
        select (held.terms #>> array['pay', e.id::text, 'days_off'])::numeric as days_off,
               held.terms #>> array['pay', e.id::text, 'daily_wage'] is not null as has_wage,
               -- One session is a whole day of who works one a day.
               case when (held.terms #>> array['pay', e.id::text, 'half_day'])::boolean
                 then 0.5 else 1 end as of_day
      ) own
     where (held.terms #>> '{rules,days_off_paid}')::boolean
       -- Only what was worked is paid: nothing is allowed.
       and not (own.has_wage and own.days_off is null)
  )
  select coalesce(jsonb_object_agg(id, days), '{}'::jsonb)
    from (
      select person.id,
             -- The free half of "X/2" is half a day off, as in payrollOf().
             person.allowed - coalesce(sum(greatest(0, person.of_day - c.paid_days))
               filter (where c.category in ('rest', 'work')), 0) as days
        from person
        join public.attendance_days d
          on d.employee_id = person.id and d.work_date between person.first and person.last
        join public.attendance_codes c on c.id = d.code_id
       group by person.id, person.first, person.last, person.allowed
      having count(*) = person.last - person.first + 1
    ) not_taken
   where days > 0
$$;

-- What holds in a month now, with the days off brought into it:
--   {"rules": {...} | null, "pay": {"<employee>": {...}}, "carried": {"<employee>": days}}
create or replace function public.payroll_terms(p_month date)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select public.payroll_rates(p_month)
    || jsonb_build_object('carried', public.days_off_carried(p_month))
$$;
