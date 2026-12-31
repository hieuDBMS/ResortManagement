-- Raising fish (FR-N01 to FR-N11, ADR 0034).
--
-- A crop ("vụ nuôi") is one pond from its preparation to the sale of its fish. Whatever
-- happens at the pond is one row of its log ("nhật ký nuôi"): a meal, a reading of the
-- water, lime, dead fish, a sample that was weighed. Nothing that follows from the log is
-- stored: size, kilos in the pond, feed for today, cost and profit are worked out in
-- src/lib/ponds from what fish_crop_board() adds up.
--
-- The log writes no income and no expense: what its feed cost is an estimate of the crop,
-- the money itself is in the book of the ponds (FR-F29).

create type public.pond_acid as enum ('heavy', 'light');

create type public.fish_entry_kind as enum (
  'prepare', 'feed', 'medicine', 'treatment', 'water', 'loss',
  'sample', 'rain', 'harvest', 'cost', 'note'
);

-- ------------------------------------------------------------------ Ponds

create table public.fish_ponds (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 40),
  area_m2 numeric(8, 1) not null check (area_m2 between 1 and 1000000),
  depth_m numeric(4, 2) not null default 1.5 check (depth_m between 0.3 and 10),
  -- Acid sulphate soil: it decides how much lime a pond needs and how often its water is read.
  acid public.pond_acid not null default 'heavy',
  note text check (length(note) <= 500),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index fish_ponds_name_idx on public.fish_ponds (lower(trim(name)));

-- ------------------------------------------------------------------ Crops

create table public.fish_crops (
  id uuid primary key default gen_random_uuid(),
  pond_id uuid not null references public.fish_ponds (id) on delete restrict,
  species text not null default 'Cá rô phi' check (length(trim(species)) between 1 and 60),
  -- The first day of its preparation.
  started_on date not null,
  -- Empty until the young fish are in the pond.
  stocked_on date,
  stocked_count integer check (stocked_count between 1 and 100000000),
  stocked_grams numeric(7, 2) check (stocked_grams between 0.01 and 10000),
  seed_cost bigint check (seed_cost between 0 and 1000000000000),
  seed_source text check (length(seed_source) <= 200),
  -- What the forecast goes by: how many of them live until the sale, and the size to sell at.
  survival_pct numeric(4, 1) not null default 85 check (survival_pct between 1 and 100),
  target_grams numeric(7, 1) not null default 600 check (target_grams between 1 and 20000),
  -- A guess of the price of a kilo. Empty = nobody said.
  sale_price integer check (sale_price between 1 and 100000000),
  -- The pond is empty again: the log no longer changes until the crop is opened again.
  ended_on date,
  lessons text check (length(lessons) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fish_crops_stocked_whole check (
    (stocked_on is null) = (stocked_count is null)
    and (stocked_on is null) = (stocked_grams is null)
  ),
  constraint fish_crops_days_in_order check (
    stocked_on >= started_on and ended_on >= coalesce(stocked_on, started_on)
  )
);

-- One crop at a time in a pond.
create unique index fish_crops_open_idx on public.fish_crops (pond_id) where ended_on is null;
create index fish_crops_pond_idx on public.fish_crops (pond_id, started_on desc);

-- ------------------------------------------------------------------ The log

create table public.fish_entries (
  id uuid primary key default gen_random_uuid(),
  crop_id uuid not null references public.fish_crops (id) on delete cascade,
  kind public.fish_entry_kind not null,
  day date not null,
  at time,
  -- One of the known jobs of src/lib/ponds/steps.ts, such as "lime-bottom".
  step text check (step ~ '^[a-z-]{2,30}$'),
  -- What was given: a feed, a medicine, a kind of lime.
  item text check (length(trim(item)) between 1 and 120),
  amount numeric(11, 3) check (amount > 0 and amount <= 10000000),
  unit text check (length(trim(unit)) between 1 and 12),
  -- For one unit. Empty = no price yet, never 0.
  unit_price numeric(13, 2) check (unit_price between 0 and 1000000000),
  -- Dead fish, or the fish of a sample.
  fish_count integer check (fish_count between 1 and 100000000),
  -- Readings. Which are good is said in src/lib/ponds/water.ts.
  ph numeric(4, 2) check (ph between 0 and 14),
  alkalinity numeric(6, 1) check (alkalinity between 0 and 2000),
  oxygen numeric(4, 1) check (oxygen between 0 and 30),
  iron numeric(6, 3) check (iron between 0 and 100),
  ammonia numeric(6, 3) check (ammonia between 0 and 100),
  nitrite numeric(6, 3) check (nitrite between 0 and 100),
  temperature numeric(4, 1) check (temperature between 5 and 50),
  clarity numeric(5, 1) check (clarity between 0 and 500),
  -- Days that have to pass after a medicine before the fish may be sold.
  withdrawal_days smallint check (withdrawal_days between 0 and 180),
  -- Fish that were weighed in "Sổ cân cá": kilos and money are read from there.
  lot_id uuid unique references public.fish_lots (id) on delete cascade,
  note text check (length(note) <= 1000),
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fish_entries_complete check (
    case kind
      when 'feed' then item is not null and amount is not null and unit = 'kg'
      when 'medicine' then item is not null
      when 'treatment' then item is not null
      when 'prepare' then item is not null
      when 'water' then num_nonnulls(
        ph, alkalinity, oxygen, iron, ammonia, nitrite, temperature, clarity) > 0
      when 'loss' then fish_count is not null
      when 'sample' then fish_count is not null and amount is not null and unit = 'kg'
      when 'harvest' then lot_id is not null or (amount is not null and unit = 'kg')
      when 'cost' then item is not null and amount is not null and unit_price is not null
      when 'note' then note is not null
      else true
    end
  ),
  constraint fish_entries_own_fields check (
    (lot_id is null or (kind = 'harvest' and amount is null and unit_price is null))
    and (withdrawal_days is null or kind = 'medicine')
    and (amount is null) = (unit is null)
  )
);

create index fish_entries_crop_idx on public.fish_entries (crop_id, day desc);
create index fish_entries_kind_idx on public.fish_entries (crop_id, kind, day desc);

-- A log says what happened during the crop, and stays as it is once the crop has ended.
create function public.guard_fish_entry()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_crop public.fish_crops;
begin
  select * into v_crop from public.fish_crops
   where id = case when tg_op = 'DELETE' then old.crop_id else new.crop_id end;
  -- The crop itself is being deleted.
  if not found then
    return old;
  end if;
  if v_crop.ended_on is not null then
    raise exception 'Vụ nuôi này đã kết thúc. Mở lại vụ rồi mới sửa được nhật ký.';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  if new.day < v_crop.started_on then
    raise exception 'Ngày này trước khi bắt đầu vụ nuôi (%).', to_char(v_crop.started_on, 'DD/MM/YYYY');
  end if;
  if new.kind in ('feed', 'loss', 'sample', 'harvest')
     and (v_crop.stocked_on is null or new.day < v_crop.stocked_on) then
    raise exception 'Ngày này ao chưa thả cá giống.';
  end if;
  return new;
end;
$$;

create trigger fish_entries_guard before insert or update or delete on public.fish_entries
  for each row execute function public.guard_fish_entry();

-- A crop that starts or stocks later than its own log would say what was not so.
create function public.guard_fish_crop()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.started_on > old.started_on and exists (
    select 1 from public.fish_entries e where e.crop_id = new.id and e.day < new.started_on
  ) then
    raise exception 'Nhật ký đã có việc trước ngày bắt đầu này.';
  end if;
  if new.stocked_on is distinct from old.stocked_on and exists (
    select 1 from public.fish_entries e
     where e.crop_id = new.id and e.kind in ('feed', 'loss', 'sample', 'harvest')
       and (new.stocked_on is null or e.day < new.stocked_on)
  ) then
    raise exception 'Nhật ký đã có lần cho ăn hoặc cân cá trước ngày thả này.';
  end if;
  if new.ended_on is not null and old.ended_on is null and exists (
    select 1 from public.fish_entries e where e.crop_id = new.id and e.day > new.ended_on
  ) then
    raise exception 'Nhật ký còn việc sau ngày kết thúc này.';
  end if;
  return new;
end;
$$;

create trigger fish_crops_guard before update on public.fish_crops
  for each row execute function public.guard_fish_crop();

create trigger fish_ponds_updated_at before update on public.fish_ponds
  for each row execute function public.set_updated_at();
create trigger fish_crops_updated_at before update on public.fish_crops
  for each row execute function public.set_updated_at();
create trigger fish_entries_updated_at before update on public.fish_entries
  for each row execute function public.set_updated_at();

create trigger fish_ponds_audit after insert or update or delete on public.fish_ponds
  for each row execute function public.audit_row();
create trigger fish_crops_audit after insert or update or delete on public.fish_crops
  for each row execute function public.audit_row();
-- New entries are not logged: they are the log.
create trigger fish_entries_audit after update or delete on public.fish_entries
  for each row execute function public.audit_row();

-- ------------------------------------------------------------------ Reading

-- What a crop comes to, for the list of ponds and for its own screen: both work out their
-- figures from this, so they never disagree. Of one crop, all readings of the water come
-- along; in the list only those of the last days of the crops that still run.
create function public.fish_crop_board(p_crop uuid default null)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'crop', to_jsonb(c) - array['created_at'],
    'totals', (
      select coalesce(jsonb_object_agg(t.kind, to_jsonb(t) - 'kind'), '{}'::jsonb)
        from (
          select e.kind, count(*) as entries,
                 coalesce(sum(e.amount) filter (where e.unit = 'kg'), 0) as kg,
                 coalesce(sum(e.fish_count), 0) as fish,
                 coalesce(sum(round(e.amount * e.unit_price)), 0) as money,
                 -- A share of the water is not bought.
                 count(*) filter (
                   where e.amount is not null and e.unit_price is null and e.unit <> '%'
                 ) as unpriced,
                 max(e.day) as last_day
            from public.fish_entries e
           where e.crop_id = c.id
           group by e.kind
        ) t),
    'days', (
      select coalesce(jsonb_agg(to_jsonb(d) order by d.day), '[]'::jsonb)
        from (
          select e.day,
                 coalesce(sum(e.amount) filter (where e.kind = 'feed'), 0) as feed,
                 coalesce(sum(e.fish_count) filter (where e.kind = 'loss'), 0) as dead
            from public.fish_entries e
           where e.crop_id = c.id and e.kind in ('feed', 'loss') and c.ended_on is null
           group by e.day
           order by e.day desc
           limit 14
        ) d),
    'samples', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'day', e.day, 'fish', e.fish_count, 'kg', e.amount) order by e.day, e.created_at), '[]'::jsonb)
        from public.fish_entries e where e.crop_id = c.id and e.kind = 'sample'),
    'harvests', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', e.id, 'day', e.day, 'kg', e.amount, 'price', e.unit_price,
               'lot_id', e.lot_id) order by e.day, e.created_at), '[]'::jsonb)
        from public.fish_entries e where e.crop_id = c.id and e.kind = 'harvest'),
    'water', (
      select coalesce(jsonb_agg(to_jsonb(w) order by w.day, w.at nulls first), '[]'::jsonb)
        from (
          select e.day, e.at, e.ph, e.alkalinity, e.oxygen, e.iron, e.ammonia, e.nitrite,
                 e.temperature, e.clarity
            from public.fish_entries e
           where e.crop_id = c.id and e.kind = 'water'
             and (p_crop is not null or c.ended_on is null)
           order by e.day desc, e.at desc nulls last
           limit case when p_crop is null then 8 else 800 end
        ) w),
    'latest', (
      select coalesce(jsonb_object_agg(m.measure, jsonb_build_object(
               'value', m.value, 'day', m.day, 'at', m.at)), '{}'::jsonb)
        from (
          select distinct on (x.key) x.key as measure, x.value, e.day, e.at
            from public.fish_entries e
            cross join lateral jsonb_each(jsonb_strip_nulls(jsonb_build_object(
              'ph', e.ph, 'alkalinity', e.alkalinity, 'oxygen', e.oxygen, 'iron', e.iron,
              'ammonia', e.ammonia, 'nitrite', e.nitrite, 'temperature', e.temperature,
              'clarity', e.clarity))) x
           where e.crop_id = c.id and e.kind = 'water' and c.ended_on is null
           order by x.key, e.day desc, e.at desc nulls last, e.created_at desc
        ) m),
    -- The last time of each job, and of each medicine.
    'care', (
      select coalesce(jsonb_agg(to_jsonb(k) order by k.day), '[]'::jsonb)
        from (
          select distinct on (e.kind, coalesce(e.step, e.item, ''))
                 e.kind, e.step, e.item, e.day, e.withdrawal_days
            from public.fish_entries e
           where e.crop_id = c.id and e.kind in ('prepare', 'medicine', 'treatment', 'rain')
             and c.ended_on is null
           order by e.kind, coalesce(e.step, e.item, ''), e.day desc
        ) k)
  ) order by c.started_on desc, c.created_at desc), '[]'::jsonb)
  from public.fish_crops c
  where p_crop is null or c.id = p_crop
$$;

-- ------------------------------------------------------------------ Access

alter table public.fish_ponds enable row level security;
alter table public.fish_crops enable row level security;
alter table public.fish_entries enable row level security;

create policy "Finance staff read ponds" on public.fish_ponds
  for select to authenticated using ((select public.can_read_finance()));
create policy "Finance staff read crops" on public.fish_crops
  for select to authenticated using ((select public.can_read_finance()));
create policy "Finance staff read pond logs" on public.fish_entries
  for select to authenticated using ((select public.can_read_finance()));

create policy "Managers add ponds" on public.fish_ponds
  for insert to authenticated with check ((select public.is_manager()));
create policy "Managers change ponds" on public.fish_ponds
  for update to authenticated using ((select public.is_manager()))
  with check ((select public.is_manager()));
create policy "Managers delete ponds" on public.fish_ponds
  for delete to authenticated using ((select public.is_manager()));
create policy "Managers add crops" on public.fish_crops
  for insert to authenticated with check ((select public.is_manager()));
create policy "Managers change crops" on public.fish_crops
  for update to authenticated using ((select public.is_manager()))
  with check ((select public.is_manager()));
create policy "Managers delete crops" on public.fish_crops
  for delete to authenticated using ((select public.is_manager()));
create policy "Managers add to pond logs" on public.fish_entries
  for insert to authenticated with check ((select public.is_manager()));
create policy "Managers change pond logs" on public.fish_entries
  for update to authenticated using ((select public.is_manager()))
  with check ((select public.is_manager()));
create policy "Managers delete from pond logs" on public.fish_entries
  for delete to authenticated using ((select public.is_manager()));

revoke all on public.fish_ponds, public.fish_crops, public.fish_entries from anon;
grant select, insert, update, delete
  on public.fish_ponds, public.fish_crops, public.fish_entries to authenticated;
grant all on public.fish_ponds, public.fish_crops, public.fish_entries to service_role;
revoke execute on function public.fish_crop_board(uuid),
  public.guard_fish_entry(), public.guard_fish_crop() from public, anon;
grant execute on function public.fish_crop_board(uuid) to authenticated, service_role;
