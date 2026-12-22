-- Online menu and orders from a QR code (FR-Q01 to FR-Q12, ADR 0021).
--
-- Guests are not signed in. They read the menu (public) and reach everything else
-- through three functions that take the secret token of a table or room:
-- menu_place(), place_menu_order() and menu_order_status(). The functions decide the
-- prices; nothing a guest sends is trusted. Managers keep the menu, managers and
-- receptionists handle orders in the kitchen. Orders write no income and no stock.

-- ------------------------------------------------------------------ Who handles orders

create function public.can_handle_orders()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_user_role() in ('manager', 'receptionist'), false)
$$;

revoke execute on function public.can_handle_orders() from public, anon;
grant execute on function public.can_handle_orders() to authenticated, service_role;

-- ------------------------------------------------------------------ The menu

-- Names are {"vi": "...", "en": "...", ...}: Vietnamese is always there, the other
-- languages are translations that may be missing.
create function public.is_menu_text(p_text jsonb, p_required boolean)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_text) = 'object'
    and (not p_required or length(trim(coalesce(p_text->>'vi', ''))) > 0)
    and not exists (
      select 1 from jsonb_each(p_text) e
      where e.key !~ '^[a-z]{2}$' or jsonb_typeof(e.value) <> 'string'
        or length(e.value #>> '{}') > 600
    )
$$;

create table public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  name jsonb not null check (public.is_menu_text(name, true)),
  sort_order integer not null default 100,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.menu_categories (id) on delete restrict,
  name jsonb not null check (public.is_menu_text(name, true)),
  description jsonb not null default '{}' check (public.is_menu_text(description, false)),
  price integer not null check (price >= 0 and price <= 100000000),
  -- Path in the menu-images bucket, without the size: "<id>/<stamp>".
  image_path text check (image_path ~ '^[0-9a-f-]{36}/[0-9]{10,16}$'),
  tags text[] not null default '{}'
    check (tags <@ array['signature', 'spicy', 'vegetarian', 'vegan', 'seafood', 'nuts']),
  -- false: "Hết món" for today, still on the menu.
  is_available boolean not null default true,
  -- false: not on the menu at all.
  is_active boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index menu_items_category_idx on public.menu_items (category_id, sort_order);

create trigger menu_categories_updated_at before update on public.menu_categories
  for each row execute function public.set_updated_at();
create trigger menu_items_updated_at before update on public.menu_items
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------ Tables and rooms

create type public.menu_place_kind as enum ('table', 'room');

create table public.menu_places (
  id uuid primary key default gen_random_uuid(),
  kind public.menu_place_kind not null,
  label text not null check (length(trim(label)) between 1 and 40),
  -- In the QR code. 128 random bits: a code cannot be guessed from another one.
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  is_active boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  unique (kind, label)
);

-- One row: whether the kitchen takes orders now.
create table public.menu_settings (
  id smallint primary key default 1 check (id = 1),
  ordering_open boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.menu_settings (id) values (1);

create trigger menu_settings_updated_at before update on public.menu_settings
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------ Orders

create type public.menu_order_status as enum ('new', 'printed', 'done', 'cancelled');

-- Lines are kept in the order as JSON, as they were when ordered (like ADR 0006):
-- [{item_id, name_vi, name, quantity, price, options[], note}]. One row is one
-- message to the kitchen, whole.
create table public.menu_orders (
  id uuid primary key default gen_random_uuid(),
  -- Chosen by the guest's page: sending again after a lost answer finds this order.
  request_id uuid not null unique,
  order_day date not null default (now() at time zone 'Asia/Ho_Chi_Minh')::date,
  -- From 1 every day, for calling out in the kitchen.
  number integer not null,
  place_id uuid not null references public.menu_places (id) on delete restrict,
  place_kind public.menu_place_kind not null,
  place_label text not null,
  lines jsonb not null check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) between 1 and 30),
  total integer not null check (total >= 0),
  note text check (length(note) <= 300),
  -- Who ordered, when many people order from one table or room (FR-Q13).
  guest_name text check (length(guest_name) <= 40),
  language text not null default 'en' check (language ~ '^[a-z]{2}$'),
  currency text check (currency ~ '^[A-Z]{3}$'),
  status public.menu_order_status not null default 'new',
  cancel_reason text check (length(cancel_reason) <= 200),
  printed_at timestamptz,
  done_at timestamptz,
  handled_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_day, number),
  check (status <> 'cancelled' or length(trim(cancel_reason)) > 0)
);

create index menu_orders_place_idx on public.menu_orders (place_id, created_at desc);
create index menu_orders_day_idx on public.menu_orders (order_day desc, number desc);

create trigger menu_orders_updated_at before update on public.menu_orders
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------ Guests

-- The table or room of a QR code, and whether orders are taken. Nothing when the
-- code is unknown or no longer used.
create function public.menu_place(p_token text)
returns table (kind public.menu_place_kind, label text, ordering_open boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select p.kind, p.label, s.ordering_open
    from public.menu_places p, public.menu_settings s
   where p.token = p_token and p.is_active and s.id = 1
$$;

-- Records an order. Errors carry a hint the guest's page translates:
-- place_unknown, ordering_closed, too_many, lines_invalid, item_unavailable.
create function public.place_menu_order(
  p_token text,
  p_request_id uuid,
  p_lines jsonb,
  p_note text default null,
  p_language text default 'en',
  p_currency text default null,
  p_guest_name text default null
)
returns table (id uuid, number integer, total integer, status public.menu_order_status)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_place public.menu_places;
  v_day date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_language text := case when p_language ~ '^[a-z]{2}$' then p_language else 'en' end;
  v_lines jsonb;
  v_total integer;
  v_number integer;
  v_wanted integer;
begin
  -- The same order sent again: its first answer was lost.
  return query
    select o.id, o.number, o.total, o.status from public.menu_orders o
     where o.request_id = p_request_id;
  if found then
    return;
  end if;

  select * into v_place from public.menu_places p where p.token = p_token and p.is_active;
  if not found then
    raise exception 'Unknown QR code' using errcode = 'P0001', hint = 'place_unknown';
  end if;
  if not (select s.ordering_open from public.menu_settings s where s.id = 1) then
    raise exception 'The kitchen takes no orders now' using errcode = 'P0001', hint = 'ordering_closed';
  end if;
  -- Every guest at a table or in a room may order from their own phone, a group of
  -- 150 too (FR-Q13); more than this from one code is someone playing with it.
  if (select count(*) from public.menu_orders o
       where o.place_id = v_place.id and o.created_at > now() - interval '10 minutes') >= 60 then
    raise exception 'Too many orders' using errcode = 'P0001', hint = 'too_many';
  end if;

  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) not between 1 and 30
    or exists (
      select 1 from jsonb_array_elements(p_lines) l
      where jsonb_typeof(l) <> 'object'
        or coalesce(l->>'item_id', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        -- OR does not promise an order: the cast only after the pattern matched.
        or case when coalesce(l->>'quantity', '') ~ '^[0-9]{1,2}$'
                then (l->>'quantity')::integer not between 1 and 20
                else true end
        or length(coalesce(l->>'note', '')) > 200
        or (l ? 'options' and (jsonb_typeof(l->'options') <> 'array' or exists (
              select 1 from jsonb_array_elements(l->'options') o
              where o #>> '{}' not in ('not_spicy', 'less_spicy', 'no_onion',
                                       'no_coriander', 'less_sugar', 'no_ice')))))
  then
    raise exception 'Order lines are not valid' using errcode = 'P0001', hint = 'lines_invalid';
  end if;

  select jsonb_agg(jsonb_build_object(
           'item_id', i.id,
           'name_vi', i.name->>'vi',
           'name', coalesce(nullif(i.name->>v_language, ''), nullif(i.name->>'en', ''), i.name->>'vi'),
           'quantity', (l.value->>'quantity')::integer,
           'price', i.price,
           'options', coalesce(l.value->'options', '[]'::jsonb),
           'note', nullif(trim(coalesce(l.value->>'note', '')), '')
         ) order by l.ordinality),
         sum(i.price * (l.value->>'quantity')::integer),
         count(*)
    into v_lines, v_total, v_wanted
    from jsonb_array_elements(p_lines) with ordinality l
    join public.menu_items i on i.id = (l.value->>'item_id')::uuid
   where i.is_active and i.is_available
     and exists (select 1 from public.menu_categories c where c.id = i.category_id and c.is_active);
  if coalesce(v_wanted, 0) <> jsonb_array_length(p_lines) then
    raise exception 'A dish is not available' using errcode = 'P0001', hint = 'item_unavailable';
  end if;

  -- Numbers from 1 each day; one order at a time takes the next one.
  perform pg_advisory_xact_lock(hashtext('menu_orders_number'));
  select coalesce(max(o.number), 0) + 1 into v_number
    from public.menu_orders o where o.order_day = v_day;

  return query
    insert into public.menu_orders as o
      (request_id, order_day, number, place_id, place_kind, place_label, lines, total,
       note, guest_name, language, currency)
    values
      (p_request_id, v_day, v_number, v_place.id, v_place.kind, v_place.label, v_lines,
       v_total, nullif(left(trim(coalesce(p_note, '')), 300), ''),
       nullif(left(trim(coalesce(p_guest_name, '')), 40), ''), v_language,
       case when p_currency ~ '^[A-Z]{3}$' then p_currency end)
    returning o.id, o.number, o.total, o.status;
end;
$$;

-- What became of the guest's own orders: only those of the same QR code, from the
-- last 24 hours.
create function public.menu_order_status(p_token text, p_ids uuid[])
returns table (id uuid, number integer, status public.menu_order_status, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.number, o.status, o.created_at
    from public.menu_orders o
    join public.menu_places p on p.id = o.place_id
   where p.token = p_token
     and o.id = any (p_ids[1:20])
     and o.created_at > now() - interval '24 hours'
   order by o.created_at desc
$$;

revoke execute on function public.menu_place(text),
  public.place_menu_order(text, uuid, jsonb, text, text, text, text),
  public.menu_order_status(text, uuid[]) from public;
grant execute on function public.menu_place(text),
  public.place_menu_order(text, uuid, jsonb, text, text, text, text),
  public.menu_order_status(text, uuid[]) to anon, authenticated, service_role;

-- ------------------------------------------------------------------ The kitchen

-- The kitchen moves an order on: printed (sent to the cooks), done (served), or
-- cancelled with a reason. Any step can be taken back.
create function public.set_menu_order_status(
  p_id uuid,
  p_status public.menu_order_status,
  p_reason text default null
)
returns public.menu_orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.menu_orders;
begin
  if not public.can_handle_orders() then
    raise exception 'Chỉ quản lý và lễ tân xử lý đơn gọi món.' using errcode = '42501';
  end if;
  if p_status = 'cancelled' and length(trim(coalesce(p_reason, ''))) = 0 then
    raise exception 'Nhập lý do hủy đơn.' using errcode = 'P0001', hint = 'reason_missing';
  end if;
  update public.menu_orders o
     set status = p_status,
         cancel_reason = case when p_status = 'cancelled' then left(trim(p_reason), 200) end,
         printed_at = case when p_status = 'new' then null else coalesce(o.printed_at, now()) end,
         done_at = case when p_status = 'done' then coalesce(o.done_at, now()) end,
         handled_by = auth.uid()
   where o.id = p_id
  returning * into v_order;
  if not found then
    raise exception 'Không tìm thấy đơn.' using errcode = 'P0002';
  end if;
  return v_order;
end;
$$;

-- The kitchen's printer takes a new order: true for one device only, so that two
-- screens printing by themselves never print it twice.
create function public.claim_menu_order(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_handle_orders() then
    raise exception 'Chỉ quản lý và lễ tân xử lý đơn gọi món.' using errcode = '42501';
  end if;
  update public.menu_orders o
     set status = 'printed', printed_at = now(), handled_by = auth.uid()
   where o.id = p_id and o.status = 'new';
  return found;
end;
$$;

-- The kitchen runs out of a dish, or has it again: "Hết món" without editing the menu.
create function public.set_menu_item_available(p_id uuid, p_available boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_handle_orders() then
    raise exception 'Chỉ quản lý và lễ tân đổi được tình trạng món.' using errcode = '42501';
  end if;
  update public.menu_items set is_available = p_available where id = p_id;
  if not found then
    raise exception 'Không tìm thấy món.' using errcode = 'P0002';
  end if;
end;
$$;

-- The kitchen stops taking orders for a while, or takes them again.
create function public.set_menu_ordering_open(p_open boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_handle_orders() then
    raise exception 'Chỉ quản lý và lễ tân mở, tạm ngưng nhận đơn.' using errcode = '42501';
  end if;
  update public.menu_settings set ordering_open = p_open where id = 1;
end;
$$;

revoke execute on function public.set_menu_order_status(uuid, public.menu_order_status, text),
  public.claim_menu_order(uuid), public.set_menu_item_available(uuid, boolean),
  public.set_menu_ordering_open(boolean) from public, anon;
grant execute on function public.set_menu_order_status(uuid, public.menu_order_status, text),
  public.claim_menu_order(uuid), public.set_menu_item_available(uuid, boolean),
  public.set_menu_ordering_open(boolean) to authenticated, service_role;

-- ------------------------------------------------------------------ Access

alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.menu_places enable row level security;
alter table public.menu_settings enable row level security;
alter table public.menu_orders enable row level security;

-- The menu is public: what is on it, for everybody.
create policy "Everybody reads the menu categories" on public.menu_categories
  for select to anon, authenticated using (is_active or (select public.is_staff()));
create policy "Everybody reads the menu" on public.menu_items
  for select to anon, authenticated using (is_active or (select public.is_staff()));

create policy "Staff read the tables and rooms" on public.menu_places
  for select to authenticated using ((select public.is_staff()));
create policy "Staff read the menu settings" on public.menu_settings
  for select to authenticated using ((select public.is_staff()));
create policy "Staff read orders" on public.menu_orders
  for select to authenticated using ((select public.is_staff()));

do $$
declare
  t text;
begin
  foreach t in array array['menu_categories', 'menu_items', 'menu_places'] loop
    execute format(
      'create policy "Managers insert %1$s" on public.%1$I for insert to authenticated with check ((select public.is_manager()))', t);
    execute format(
      'create policy "Managers update %1$s" on public.%1$I for update to authenticated using ((select public.is_manager())) with check ((select public.is_manager()))', t);
    execute format(
      'create policy "Managers delete %1$s" on public.%1$I for delete to authenticated using ((select public.is_manager()))', t);
  end loop;
end;
$$;

create policy "Managers open and close ordering" on public.menu_settings
  for update to authenticated
  using ((select public.is_manager())) with check ((select public.is_manager()));

revoke all on public.menu_categories, public.menu_items, public.menu_places,
  public.menu_settings, public.menu_orders from anon, authenticated;
grant select on public.menu_categories, public.menu_items to anon;
grant select, insert, update, delete on public.menu_categories, public.menu_items,
  public.menu_places to authenticated;
grant select, update on public.menu_settings to authenticated;
-- Orders change only through the functions above.
grant select on public.menu_orders to authenticated;
grant all on public.menu_categories, public.menu_items, public.menu_places,
  public.menu_settings, public.menu_orders to service_role;

create trigger menu_items_audit after insert or update or delete on public.menu_items
  for each row execute function public.audit_row();
create trigger menu_places_audit after insert or update or delete on public.menu_places
  for each row execute function public.audit_row();

-- ------------------------------------------------------------------ Supabase only

-- Pictures of the dishes, and new orders sent to the kitchen's screen at once. The
-- tests run without Supabase's storage and realtime, so both are skipped there.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('menu-images', 'menu-images', true, 3145728,
            array['image/webp', 'image/jpeg'])
    on conflict (id) do nothing;

    -- Storage reads the object before it replaces or deletes it: both need this too.
    execute $p$create policy "Managers read menu images" on storage.objects
      for select to authenticated
      using (bucket_id = 'menu-images' and (select public.is_manager()))$p$;
    execute $p$create policy "Managers add menu images" on storage.objects
      for insert to authenticated
      with check (bucket_id = 'menu-images' and (select public.is_manager()))$p$;
    execute $p$create policy "Managers replace menu images" on storage.objects
      for update to authenticated
      using (bucket_id = 'menu-images' and (select public.is_manager()))$p$;
    execute $p$create policy "Managers delete menu images" on storage.objects
      for delete to authenticated
      using (bucket_id = 'menu-images' and (select public.is_manager()))$p$;
  end if;

  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.menu_orders;
  end if;
end;
$$;
