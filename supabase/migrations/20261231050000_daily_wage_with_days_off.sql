-- A daily wage with paid days off (FR-H20, ADR 0017): somebody is paid an amount for a day,
-- the same in a short and in a long month, and still has days off that are paid.
--
--   * daily_wage without days_off: only the days worked are paid, as before (FR-H18).
--   * daily_wage with days_off: that many days off a month are paid at the wage, more are
--     not, and those not taken are saved, as with a salary (FR-H11, FR-H17).
--
-- Nobody's pay changes here: until now a daily wage could not have days off.

alter table public.employee_pay
  drop constraint employee_pay_daily_no_days_off,
  -- None is written as null, so that there is one way to say it.
  add constraint employee_pay_daily_days_off
    check (daily_wage is null or days_off is null or days_off > 0);

comment on column public.employee_pay.days_off is
  'Own days off a month; null: those of the rules, or none that is paid with a daily wage';

-- Days off each person brings into a month: {"<employee>": days}, only those above 0.
-- It asks for the month before, which asks for the one before that, until a closed month
-- (it has a copy) or a month without paid days off.
create or replace function public.days_off_carried(p_month date)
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
                   -- Only the days worked are paid: nothing is allowed or added.
                   v_terms #>> array['pay', e.id::text, 'daily_wage'] is not null
                     and v_terms #>> array['pay', e.id::text, 'days_off'] is null as by_day,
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
