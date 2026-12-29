-- Days off that are paid, those not taken kept as time off in lieu ("nghỉ bù"), people paid
-- by the day and people who work one session a day (FR-H11, FR-H12, FR-H17 to FR-H19, ADR 0017).
--
-- Rules kept by the database:
--   * Whether the days off of a month are paid belongs to its rules, so months before the
--     change, and closed months, keep the pay they had.
--   * What a person has saved is worked out from the months before, never stored. A closed
--     month keeps a copy with its rules and salaries.
--   * A person has a monthly salary or a daily wage from a month on, never both. Who is
--     paid by the day gets the days worked and no paid day off; days saved before stay.
--   * Who works one session a day ("half_day") has half a day as a whole one: a session
--     worked leaves no day off, a day off is half a day, and so are the days allowed.

alter table public.payroll_rules
  add column days_off_paid boolean not null default false,
  -- No longer used: a day off that was not taken is time off later, never money.
  alter column unused_day_off_rate set default 0;

alter table public.employee_pay
  alter column monthly_salary drop not null,
  -- VND for a day of work, half of it for half a day.
  add column daily_wage bigint check (daily_wage between 0 and 10000000),
  -- One session a day. The salary stays that of whole days, so a session is half a day's pay.
  add column half_day boolean not null default false,
  add constraint employee_pay_half_day_salary check (not half_day or monthly_salary is not null),
  add constraint employee_pay_one_way check (num_nonnulls(monthly_salary, daily_wage) = 1),
  add constraint employee_pay_daily_no_days_off check (daily_wage is null or days_off is null);

-- Days off each person brings into a month: {"<employee>": days}, only those above 0.
-- It asks for the month before, which asks for the one before that, until a closed month
-- (it has a copy) or a month without paid days off.
create function public.days_off_carried(p_month date)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_first date := (date_trunc('month', p_month) - interval '1 month')::date;
  v_last date := (date_trunc('month', p_month) - interval '1 day')::date;
  v_terms jsonb;
begin
  if not exists (
    select 1 from public.payroll_rules where days_off_paid and from_month <= v_first
  ) then
    return '{}'::jsonb;
  end if;
  v_terms := public.payroll_month(v_first);
  if not coalesce((v_terms #>> '{rules,days_off_paid}')::boolean, false) then
    return '{}'::jsonb;
  end if;
  return coalesce((
    select jsonb_object_agg(id, days)
      from (
        select m.id,
               -- What is left of the days brought in, and what this month adds. A month
               -- adds only when the person was here all of it and every day is marked.
               case when m.by_day then m.carried
                 else greatest(0, m.carried - greatest(0, m.off - m.allowed))
                   + case when m.complete then greatest(0, m.allowed - m.off) else 0 end
               end as days
          from (
            select e.id,
                   coalesce((v_terms #>> array['carried', e.id::text])::numeric, 0) as carried,
                   v_terms #>> array['pay', e.id::text, 'daily_wage'] is not null as by_day,
                   share.of_day * coalesce((v_terms #>> array['pay', e.id::text, 'days_off'])::numeric,
                     (v_terms #>> '{rules,days_off}')::numeric) as allowed,
                   -- The free half of "X/2" is half a day off, as in payrollOf(), but not
                   -- for somebody who works one session a day.
                   coalesce(sum(greatest(0, share.of_day - c.paid_days))
                     filter (where c.category in ('rest', 'work')), 0) as off,
                   e.start_date <= v_first and coalesce(e.end_date >= v_last, true)
                     and count(d.id) = v_last - v_first + 1 as complete
              from public.employees e
              cross join lateral (
                select case when (v_terms #>> array['pay', e.id::text, 'half_day'])::boolean
                         then 0.5 else 1 end as of_day
              ) share
              left join public.attendance_days d
                on d.employee_id = e.id and d.work_date between v_first and v_last
              left join public.attendance_codes c on c.id = d.code_id
             where coalesce(e.end_date >= v_first, true)
             group by e.id, share.of_day
          ) m
      ) saved
     where days > 0
  ), '{}'::jsonb);
end;
$$;
revoke execute on function public.days_off_carried(date) from public, anon;
grant execute on function public.days_off_carried(date) to authenticated, service_role;

-- What holds in a month now, with the days off brought into it:
--   {"rules": {...} | null, "pay": {"<employee>": {...}}, "carried": {"<employee>": days}}
create or replace function public.payroll_terms(p_month date)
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
    ), '{}'::jsonb),
    'carried', public.days_off_carried(p_month)
  )
$$;
