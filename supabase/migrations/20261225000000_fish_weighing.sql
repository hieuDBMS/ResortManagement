-- The fish weighing book (FR-W01 to FR-W14, ADR 0025).
--
-- A lot ("đợt cân") is one sale of fish to a trader, over one night or two. The fish is
-- weighed by the basket ("rổ"), and the baskets are poured into the boxes ("hộp") on the
-- trader's truck.
--
-- The phone at the pond keeps weighing without a network. It chooses every id itself,
-- keeps what it recorded and sends it again until there is an answer. So what it sends may
-- arrive twice, late, or after a newer change from somewhere else, and sync_fish_lot()
-- has to give the same result every time.
--
-- The number of a box is never stored: it is its place among the boxes that have fish in
-- them. An emptied box therefore leaves no gap, and the others count on by themselves.

-- ------------------------------------------------------------------ What a lot is

create type public.fish_box_rule as enum ('kg', 'baskets', 'manual');

-- A number that may be missing, from 0 up to a limit.
create function public.is_fish_figure(p_value jsonb, p_max numeric)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case coalesce(jsonb_typeof(p_value), 'null')
    when 'null' then true
    when 'number' then (p_value #>> '{}')::numeric between 0 and p_max
    else false
  end
$$;

-- How the money is worked out:
--   {"mode": "grade", "grades": [{"id": "a", "name": "Cá đạt", "price": 25000}]}
-- grade: each box holds one grade; ratio: "pct" of the fish is of a lower grade, as a sample
-- showed; split: "kg" of the lower grades was read off; lump: one sum for all of it.
create function public.is_fish_pricing(p_pricing jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when jsonb_typeof(p_pricing) is distinct from 'object'
      or coalesce(p_pricing ->> 'mode', '') not in ('grade', 'ratio', 'split', 'lump')
      or not public.is_fish_figure(p_pricing -> 'lump', 1000000000000)
      or jsonb_typeof(p_pricing -> 'grades') is distinct from 'array'
      then false
    when jsonb_array_length(p_pricing -> 'grades') not between 1 and 8 then false
    else not exists (
      select 1 from jsonb_array_elements(p_pricing -> 'grades') g
       where jsonb_typeof(g) <> 'object'
          or coalesce(g ->> 'id', '') !~ '^[a-z]$'
          or length(trim(coalesce(g ->> 'name', ''))) not between 1 and 40
          or not public.is_fish_figure(g -> 'price', 100000000)
          or not public.is_fish_figure(g -> 'pct', 100)
          or not public.is_fish_figure(g -> 'kg', 1000000)
    )
  end
$$;

create table public.fish_lots (
  id uuid primary key,
  number text not null unique default '',
  lot_date date not null,
  buyer_name text check (length(buyer_name) <= 120),
  buyer_phone text check (length(buyer_phone) <= 40),
  vehicle text check (length(vehicle) <= 60),
  pond text check (length(pond) <= 80),
  note text check (length(note) <= 1000),
  -- When a box is full, the next basket goes into the next one by itself.
  box_rule public.fish_box_rule not null default 'kg',
  box_size numeric(8, 2) not null default 500 check (box_size > 0),
  pricing jsonb not null default
    '{"mode": "grade", "grades": [{"id": "a", "name": "Cá đạt", "price": null}]}'::jsonb
    check (public.is_fish_pricing(pricing)),
  -- Taken off each basket, and off what is left for water and loss.
  tare_kg numeric(5, 2) not null default 0 check (tare_kg between 0 and 100),
  shrink_pct numeric(5, 2) not null default 0 check (shrink_pct between 0 and 100),
  cost bigint not null default 0 check (cost between 0 and 1000000000000),
  advance bigint not null default 0 check (advance between 0 and 1000000000000),
  -- Empty baskets that were weighed, and what the trader's scale showed for a known weight:
  -- {"tare": [{"at", "baskets", "kg"}], "scale": [{"at", "real", "shown"}]}
  checks jsonb not null default '{}'::jsonb
    check (jsonb_typeof(checks) = 'object' and length(checks::text) <= 8000),
  -- Settled with the trader: weights and prices no longer change until it is opened again.
  closed_at timestamptz,
  -- "Xóa" only puts it aside: a night of weighing cannot be done again.
  deleted_at timestamptz,
  income_id uuid references public.incomes (id) on delete set null,
  -- Boxes came from or went to another lot: a phone reads all of it again.
  reset_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index fish_lots_date_idx on public.fish_lots (lot_date desc, created_at desc);
create index fish_lots_income_idx on public.fish_lots (income_id);

create table public.fish_boxes (
  id uuid primary key,
  lot_id uuid not null references public.fish_lots (id) on delete cascade,
  -- Only the order. A box put between two others gets a value between theirs.
  position double precision not null,
  -- Id of a grade in the lot's pricing.
  grade text not null default 'a' check (grade ~ '^[a-z]$'),
  -- A price of its own, instead of the one of its grade.
  price integer check (price between 0 and 100000000),
  -- What the trader wrote down for it.
  trader_baskets integer check (trader_baskets between 0 and 100000),
  trader_kg numeric(9, 2) check (trader_kg between 0 and 1000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index fish_boxes_lot_idx on public.fish_boxes (lot_id, position);

create table public.fish_baskets (
  id uuid primary key,
  box_id uuid not null references public.fish_boxes (id) on delete cascade,
  kg numeric(7, 2) not null check (kg > 0 and kg <= 5000),
  -- What was typed first: a weight that was corrected later can be told from the others.
  first_kg numeric(7, 2) not null check (first_kg > 0 and first_kg <= 5000),
  -- By the clock of the phone, as is the order of the baskets.
  weighed_at timestamptz not null,
  -- Taken out of the count; it stays in the book and can be brought back.
  deleted_at timestamptz,
  -- The phone's clock at the last change, always later than the version that it replaces:
  -- of two versions the later one stays, in whatever order they arrive.
  changed_ms bigint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index fish_baskets_box_idx on public.fish_baskets (box_id, weighed_at);

create trigger fish_lots_number before insert on public.fish_lots
  for each row execute function public.assign_doc_number('CC', 'lot_date');

create trigger fish_lots_updated_at before update on public.fish_lots
  for each row execute function public.set_updated_at();
create trigger fish_boxes_updated_at before update on public.fish_boxes
  for each row execute function public.set_updated_at();
create trigger fish_baskets_updated_at before update on public.fish_baskets
  for each row execute function public.set_updated_at();

-- New boxes and baskets are not logged: hundreds a night, and they are in the book itself.
create trigger fish_lots_audit after insert or update or delete on public.fish_lots
  for each row execute function public.audit_row();
create trigger fish_boxes_audit after update or delete on public.fish_boxes
  for each row execute function public.audit_row();
create trigger fish_baskets_audit after update or delete on public.fish_baskets
  for each row execute function public.audit_row();

-- ------------------------------------------------------------------ The money that came in

-- "Ghi khoản thu" of a lot saves the income under the id of the lot (the form's request id,
-- ADR 0010), so both are tied in one statement and a second tap cannot record it twice.
create function public.tie_income_to_fish_lot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.fish_lots set income_id = new.id where id = new.id;
  return null;
end;
$$;

create trigger incomes_tie_fish_lot after insert on public.incomes
  for each row execute function public.tie_income_to_fish_lot();

-- ------------------------------------------------------------------ Reading

-- A lot as the screens read it, with the income that was recorded for it.
create function public.fish_lot_json(p_lot public.fish_lots)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select to_jsonb(p_lot) - array['reset_at', 'updated_at']
    || jsonb_build_object('income', (
         select jsonb_build_object('id', i.id, 'number', i.number,
                                   'income_date', i.income_date, 'amount', i.amount)
           from public.incomes i
          where i.id = p_lot.income_id and i.voided_at is null))
$$;

-- Every lot with the totals of its boxes, the newest first, in one value: rows would stop
-- at 1000 without a word. It runs with the rights of the caller.
create function public.fish_book()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(
           public.fish_lot_json(l)
             || jsonb_build_object('boxes', coalesce(b.boxes, '[]'::jsonb))
           order by l.lot_date desc, l.created_at desc), '[]'::jsonb)
    from public.fish_lots l
    left join lateral (
      select jsonb_agg(jsonb_build_object(
               'id', t.id, 'position', t.position, 'grade', t.grade, 'price', t.price,
               'trader_baskets', t.trader_baskets, 'trader_kg', t.trader_kg,
               'baskets', t.baskets, 'kg', t.kg,
               'first_at', t.first_at, 'last_at', t.last_at) order by t.position) as boxes
        from (
          select x.id, x.position, x.grade, x.price, x.trader_baskets, x.trader_kg,
                 count(*) as baskets, sum(k.kg) as kg,
                 min(k.weighed_at) as first_at, max(k.weighed_at) as last_at
            from public.fish_boxes x
            join public.fish_baskets k on k.box_id = x.id and k.deleted_at is null
           where x.lot_id = l.id
           group by x.id
        ) t
    ) b on true
$$;

-- ------------------------------------------------------------------ Weighing

-- True when a lot is closed and the call that is running does not open or close it itself:
-- the last baskets of the night may come together with "Chốt đợt".
create function public.fish_lot_stays_closed(
  p_lot_id uuid, p_synced_lot_id uuid, p_synced_was_closed boolean
)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.fish_lots l
     where l.id = p_lot_id and l.closed_at is not null
       and (l.id <> p_synced_lot_id or p_synced_was_closed))
$$;

-- Takes what a phone recorded and answers with what changed since it last asked. Without
-- rows it only answers, so the same call keeps every open screen up to date.
--
-- p_lot, p_boxes: the changed fields only ("patches"); p_baskets: whole baskets. A lot or
-- a box that does not exist yet is created. Anything may be sent again.
-- The answer: {now, full, can_write, lot, boxes, baskets}. "full" means: forget what you had.
create function public.sync_fish_lot(
  p_lot_id uuid,
  p_since timestamptz default null,
  p_lot jsonb default null,
  p_boxes jsonb default null,
  p_baskets jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_manager boolean := public.is_manager();
  -- Rows of a transaction that was still open at the last answer carry an earlier time.
  v_since timestamptz := p_since - interval '30 seconds';
  v_full boolean;
  v_was_closed boolean := false;
  v_lot public.fish_lots;
  v_new_lot public.fish_lots;
  v_patch jsonb;
  v_box public.fish_boxes;
  v_new_box public.fish_boxes;
begin
  if not public.can_read_finance() then
    raise exception 'Bạn không có quyền xem sổ cân cá.' using errcode = '42501';
  end if;

  if p_lot is not null or p_boxes is not null or p_baskets is not null then
    if not v_manager then
      raise exception 'Chỉ quản lý ghi được sổ cân cá.' using errcode = '42501';
    end if;

    -- One phone after the other: the lock also makes a second copy of a request wait.
    perform 1 from public.fish_lots where id = p_lot_id for update;
    if not found and p_lot is not null then
      insert into public.fish_lots (id, lot_date)
      values (p_lot_id, coalesce((p_lot ->> 'lot_date')::date,
                                 (now() at time zone 'Asia/Ho_Chi_Minh')::date))
      on conflict (id) do nothing;
    end if;
    select * into v_lot from public.fish_lots where id = p_lot_id for update;
    if not found then
      raise exception 'Đợt cân này không còn trên máy chủ.'
        using errcode = 'P0002', hint = 'lot_missing';
    end if;
    v_was_closed := v_lot.closed_at is not null;

    if p_lot is not null then
      v_new_lot := jsonb_populate_record(v_lot, p_lot - array[
        'id', 'number', 'reset_at', 'created_at', 'updated_at', 'income']);
      if v_was_closed and v_new_lot.closed_at is not null and
         (v_new_lot.pricing, v_new_lot.tare_kg, v_new_lot.shrink_pct)
           is distinct from (v_lot.pricing, v_lot.tare_kg, v_lot.shrink_pct) then
        raise exception 'Đợt cân đã chốt. Mở lại đợt rồi mới sửa được giá.'
          using errcode = 'P0001', hint = 'lot_closed';
      end if;
      if v_new_lot is distinct from v_lot then
        update public.fish_lots
           set lot_date = v_new_lot.lot_date,
               buyer_name = nullif(trim(v_new_lot.buyer_name), ''),
               buyer_phone = nullif(trim(v_new_lot.buyer_phone), ''),
               vehicle = nullif(trim(v_new_lot.vehicle), ''),
               pond = nullif(trim(v_new_lot.pond), ''),
               note = nullif(trim(v_new_lot.note), ''),
               box_rule = v_new_lot.box_rule,
               box_size = v_new_lot.box_size,
               pricing = v_new_lot.pricing,
               tare_kg = v_new_lot.tare_kg,
               shrink_pct = v_new_lot.shrink_pct,
               cost = v_new_lot.cost,
               advance = v_new_lot.advance,
               checks = v_new_lot.checks,
               closed_at = v_new_lot.closed_at,
               deleted_at = v_new_lot.deleted_at,
               income_id = v_new_lot.income_id
         where id = p_lot_id
        returning * into v_lot;
      end if;
    end if;

    for v_patch in select value from jsonb_array_elements(coalesce(p_boxes, '[]'::jsonb)) loop
      insert into public.fish_boxes (id, lot_id, position)
      values ((v_patch ->> 'id')::uuid, p_lot_id,
              coalesce((v_patch ->> 'position')::double precision, 1))
      on conflict (id) do nothing;
      select * into v_box from public.fish_boxes where id = (v_patch ->> 'id')::uuid;
      v_new_box := jsonb_populate_record(v_box, v_patch - array[
        'id', 'lot_id', 'created_at', 'updated_at']);
      if v_new_box is distinct from v_box then
        -- The trader's figures may still be written down after the lot was closed.
        if (v_new_box.grade, v_new_box.price) is distinct from (v_box.grade, v_box.price)
          and public.fish_lot_stays_closed(v_box.lot_id, p_lot_id, v_was_closed) then
          raise exception 'Đợt cân đã chốt. Mở lại đợt rồi mới sửa được hộp.'
            using errcode = 'P0001', hint = 'lot_closed';
        end if;
        update public.fish_boxes
           set position = v_new_box.position,
               grade = v_new_box.grade,
               price = v_new_box.price,
               trader_baskets = v_new_box.trader_baskets,
               trader_kg = v_new_box.trader_kg
         where id = v_box.id;
      end if;
    end loop;

    -- Refused only for what would change something: rows whose answer was lost come again
    -- after the lot was closed, and are in the book already.
    if exists (
      select 1
        from jsonb_to_recordset(coalesce(p_baskets, '[]'::jsonb))
               as s (id uuid, box_id uuid, changed_ms bigint)
        left join public.fish_baskets k on k.id = s.id
        join public.fish_boxes b on b.id in (s.box_id, k.box_id)
       where (k.id is null or k.changed_ms < s.changed_ms)
         and public.fish_lot_stays_closed(b.lot_id, p_lot_id, v_was_closed)
    ) then
      raise exception 'Đợt cân đã chốt. Mở lại đợt rồi mới ghi thêm được.'
        using errcode = 'P0001', hint = 'lot_closed';
    end if;

    insert into public.fish_baskets as k
      (id, box_id, kg, first_kg, weighed_at, deleted_at, changed_ms)
    select s.id, s.box_id, s.kg, coalesce(s.first_kg, s.kg),
           to_timestamp(s.weighed_at / 1000.0), to_timestamp(s.deleted_at / 1000.0),
           s.changed_ms
      from jsonb_to_recordset(coalesce(p_baskets, '[]'::jsonb)) as s
             (id uuid, box_id uuid, kg numeric, first_kg numeric, weighed_at bigint,
              deleted_at bigint, changed_ms bigint)
    on conflict (id) do update
      set box_id = excluded.box_id,
          kg = excluded.kg,
          weighed_at = excluded.weighed_at,
          deleted_at = excluded.deleted_at,
          changed_ms = excluded.changed_ms
      where k.changed_ms < excluded.changed_ms;
  end if;

  select * into v_lot from public.fish_lots where id = p_lot_id;
  v_full := p_since is null or v_lot.id is null or coalesce(v_lot.reset_at > v_since, false);

  return jsonb_build_object(
    'now', v_now,
    'full', v_full,
    'can_write', v_manager,
    'lot', case when v_lot.id is not null then public.fish_lot_json(v_lot) end,
    'boxes', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', b.id, 'position', b.position, 'grade', b.grade, 'price', b.price,
               'trader_baskets', b.trader_baskets, 'trader_kg', b.trader_kg))
        from public.fish_boxes b
       where b.lot_id = p_lot_id and (v_full or b.updated_at > v_since)), '[]'::jsonb),
    'baskets', coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
               'id', k.id, 'box_id', k.box_id, 'kg', k.kg,
               'first_kg', nullif(k.first_kg, k.kg),
               'weighed_at', round(extract(epoch from k.weighed_at) * 1000)::bigint,
               'deleted_at', round(extract(epoch from k.deleted_at) * 1000)::bigint,
               'changed_ms', k.changed_ms)))
        from public.fish_baskets k
        join public.fish_boxes b on b.id = k.box_id
       where b.lot_id = p_lot_id and (v_full or k.updated_at > v_since)), '[]'::jsonb)
  );
end;
$$;

-- ------------------------------------------------------------------ Splitting and joining lots

-- Moves boxes into a new lot, which starts with the same trader and prices. The id of the
-- new lot is chosen by the caller: a second call finds the boxes moved already.
create function public.split_fish_lot(p_lot_id uuid, p_box_ids uuid[], p_new_lot_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lot public.fish_lots;
  v_day date;
begin
  if not public.is_manager() then
    raise exception 'Chỉ quản lý sửa được sổ cân cá.' using errcode = '42501';
  end if;
  if exists (select 1 from public.fish_lots where id = p_new_lot_id) then
    return;
  end if;
  select * into v_lot from public.fish_lots where id = p_lot_id for update;
  if not found then
    raise exception 'Đợt cân này không còn trên máy chủ.' using errcode = 'P0002';
  end if;
  if v_lot.closed_at is not null then
    raise exception 'Đợt cân đã chốt. Mở lại đợt rồi mới tách được.'
      using errcode = 'P0001', hint = 'lot_closed';
  end if;

  select (min(k.weighed_at) at time zone 'Asia/Ho_Chi_Minh')::date into v_day
    from public.fish_baskets k
    join public.fish_boxes b on b.id = k.box_id
   where b.lot_id = p_lot_id and b.id = any (p_box_ids) and k.deleted_at is null;
  if v_day is null then
    raise exception 'Các hộp đã chọn không có rổ nào.' using errcode = 'P0001';
  end if;

  insert into public.fish_lots (id, lot_date, buyer_name, buyer_phone, vehicle, pond,
                                box_rule, box_size, pricing, tare_kg, shrink_pct, reset_at)
  values (p_new_lot_id, v_day, v_lot.buyer_name, v_lot.buyer_phone, v_lot.vehicle, v_lot.pond,
          v_lot.box_rule, v_lot.box_size, v_lot.pricing, v_lot.tare_kg, v_lot.shrink_pct,
          clock_timestamp());
  update public.fish_boxes set lot_id = p_new_lot_id
   where lot_id = p_lot_id and id = any (p_box_ids);
  update public.fish_lots set reset_at = clock_timestamp() where id = p_lot_id;
end;
$$;

-- Puts the boxes of one lot behind those of another and sets the emptied lot aside.
create function public.merge_fish_lots(p_from uuid, p_into uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from public.fish_lots;
  v_into public.fish_lots;
  v_shift double precision;
begin
  if not public.is_manager() then
    raise exception 'Chỉ quản lý sửa được sổ cân cá.' using errcode = '42501';
  end if;
  -- Always in the same order, so that two calls cannot wait for each other.
  perform 1 from public.fish_lots where id in (p_from, p_into) order by id for update;
  select * into v_from from public.fish_lots where id = p_from;
  select * into v_into from public.fish_lots where id = p_into;
  if v_from.id is null or v_into.id is null or p_from = p_into then
    raise exception 'Đợt cân này không còn trên máy chủ.' using errcode = 'P0002';
  end if;
  if v_from.closed_at is not null or v_into.closed_at is not null then
    raise exception 'Đợt cân đã chốt. Mở lại đợt rồi mới gộp được.'
      using errcode = 'P0001', hint = 'lot_closed';
  end if;
  if v_from.income_id is not null then
    raise exception 'Đợt % đã ghi khoản thu. Hãy gỡ hoặc xóa khoản thu đó trước khi gộp.',
      v_from.number using errcode = 'P0001';
  end if;

  select coalesce((select max(position) from public.fish_boxes where lot_id = p_into), 0) + 1
         - coalesce((select min(position) from public.fish_boxes where lot_id = p_from), 0)
    into v_shift;
  update public.fish_boxes b
     set lot_id = p_into,
         position = b.position + v_shift,
         -- A grade that the other lot does not have becomes its first one.
         grade = case when exists (
                   select 1 from jsonb_array_elements(v_into.pricing -> 'grades') g
                    where g ->> 'id' = b.grade)
                 then b.grade else v_into.pricing -> 'grades' -> 0 ->> 'id' end
   where b.lot_id = p_from;

  update public.fish_lots
     set cost = v_into.cost + v_from.cost,
         advance = v_into.advance + v_from.advance,
         lot_date = least(v_into.lot_date, v_from.lot_date),
         reset_at = clock_timestamp()
   where id = p_into;
  update public.fish_lots
     set cost = 0, advance = 0, deleted_at = now(), reset_at = clock_timestamp()
   where id = p_from;
end;
$$;

-- ------------------------------------------------------------------ Access

alter table public.fish_lots enable row level security;
alter table public.fish_boxes enable row level security;
alter table public.fish_baskets enable row level security;

create policy "Finance staff read fish lots" on public.fish_lots
  for select to authenticated using ((select public.can_read_finance()));
create policy "Finance staff read fish boxes" on public.fish_boxes
  for select to authenticated using ((select public.can_read_finance()));
create policy "Finance staff read fish baskets" on public.fish_baskets
  for select to authenticated using ((select public.can_read_finance()));

-- Rows change only through the functions above.
revoke all on public.fish_lots, public.fish_boxes, public.fish_baskets
  from anon, authenticated;
grant select on public.fish_lots, public.fish_boxes, public.fish_baskets to authenticated;
grant all on public.fish_lots, public.fish_boxes, public.fish_baskets to service_role;

revoke execute on function public.fish_book(),
  public.fish_lot_json(public.fish_lots),
  public.fish_lot_stays_closed(uuid, uuid, boolean),
  public.sync_fish_lot(uuid, timestamptz, jsonb, jsonb, jsonb),
  public.split_fish_lot(uuid, uuid[], uuid),
  public.merge_fish_lots(uuid, uuid),
  public.tie_income_to_fish_lot() from public, anon;
revoke execute on function public.tie_income_to_fish_lot(),
  public.fish_lot_stays_closed(uuid, uuid, boolean) from authenticated;
grant execute on function public.fish_book(),
  public.fish_lot_json(public.fish_lots),
  public.sync_fish_lot(uuid, timestamptz, jsonb, jsonb, jsonb),
  public.split_fish_lot(uuid, uuid[], uuid),
  public.merge_fish_lots(uuid, uuid) to authenticated, service_role;
