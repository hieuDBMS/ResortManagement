-- Inventory: items, warehouses, suppliers, stock documents and the stock
-- ledger (FR-I01 to FR-I10). See docs/adr/0014-stock-ledger.md.
--
-- Rules kept by the database, so every screen and report sees the same stock:
--   * Stock is never stored: it is the sum of stock_movements, which only
--     post_stock_document() and void_stock_document() write.
--   * Stock never goes below zero, today or on any earlier day.
--   * Every movement carries its value. Goods leave at the weighted average
--     cost of their warehouse; the last unit takes what value is left, so an
--     empty shelf is always worth 0.
--   * A posted document never changes. Deleting it writes the opposite
--     movements on the same date; editing it does the same and posts the new
--     version in one transaction (FR-I11).

-- ---------------------------------------------------------------- Catalogues

create type public.stock_document_type as enum ('receipt', 'issue', 'transfer', 'count');

create table public.warehouses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create unique index warehouses_name_key on public.warehouses (lower(name));

create table public.item_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  -- Proposed when a receipt is also written down as an expense.
  expense_category_id uuid references public.expense_categories (id),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create unique index item_categories_name_key on public.item_categories (lower(name));

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  tax_code text,
  contact_name text,
  phone text,
  email text,
  address text,
  payment_terms_days integer check (payment_terms_days between 0 and 365),
  note text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id),
  updated_at timestamptz not null default now()
);

create unique index suppliers_name_key on public.suppliers (lower(name));

-- Purchase units of an item: [{"name": "thùng", "factor": 24}] means that one
-- "thùng" is 24 of the base unit. Names differ from each other and from it.
create function public.item_units_valid(p_units jsonb, p_base_unit text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_unit jsonb;
  v_names text[] := array[lower(trim(p_base_unit))];
  v_name text;
  v_factor numeric;
begin
  if jsonb_typeof(p_units) is distinct from 'array' then
    return false;
  end if;
  for v_unit in select value from jsonb_array_elements(p_units) loop
    if jsonb_typeof(v_unit) <> 'object'
      or jsonb_typeof(v_unit -> 'name') is distinct from 'string'
      or jsonb_typeof(v_unit -> 'factor') is distinct from 'number'
    then
      return false;
    end if;
    v_name := lower(trim(v_unit ->> 'name'));
    v_factor := (v_unit ->> 'factor')::numeric;
    if v_name = '' or v_name = any (v_names)
      or v_factor <= 0 or v_factor > 1000000 or v_factor <> round(v_factor, 3)
    then
      return false;
    end if;
    v_names := v_names || v_name;
  end loop;
  return true;
end;
$$;

create table public.items (
  id uuid primary key default gen_random_uuid(),
  sku text not null default '',
  name text not null check (length(trim(name)) > 0),
  category_id uuid not null references public.item_categories (id),
  base_unit text not null check (length(trim(base_unit)) > 0),
  units jsonb not null default '[]'::jsonb,
  -- For all warehouses together; 0 means that nobody watches it.
  min_stock numeric(14, 3) not null default 0 check (min_stock >= 0),
  -- Receipts must say when the goods expire.
  track_expiry boolean not null default false,
  note text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id),
  updated_at timestamptz not null default now(),
  constraint items_units_valid check (public.item_units_valid(units, base_unit))
);

create unique index items_sku_key on public.items (lower(sku));
create unique index items_name_key on public.items (lower(name));
create index items_category_idx on public.items (category_id);

insert into public.warehouses (name, sort_order) values
  ('Kho tổng', 1), ('Kho bếp', 2), ('Kho quầy bar', 3),
  ('Kho buồng phòng', 4), ('Kho kỹ thuật', 5);

insert into public.item_categories (name, expense_category_id, sort_order)
select v.name, e.id, v.sort_order
  from (values
    ('Thực phẩm', 'Thực phẩm', 1),
    ('Đồ uống', 'Đồ uống', 2),
    ('Đồ dùng cho khách', 'Vật tư buồng phòng', 3),
    ('Vật tư buồng phòng', 'Vật tư buồng phòng', 4),
    ('Đồ vải', 'Vật tư buồng phòng', 5),
    ('Hóa chất, tẩy rửa', 'Vật tư buồng phòng', 6),
    ('Vật tư kỹ thuật', 'Sửa chữa & bảo trì', 7),
    ('Văn phòng phẩm', 'Văn phòng phẩm', 8),
    ('Khác', 'Khác', 9)
  ) as v (name, expense_category, sort_order)
  -- A manager may have renamed an expense category: then nothing is proposed.
  left join public.expense_categories e on e.name = v.expense_category;

-- ---------------------------------------------------------------- Documents

create table public.stock_documents (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  type public.stock_document_type not null,
  doc_date date not null,
  warehouse_id uuid not null references public.warehouses (id),
  to_warehouse_id uuid references public.warehouses (id),
  supplier_id uuid references public.suppliers (id),
  department_id uuid references public.departments (id),
  reason text,
  note text,
  -- Goods received, issued or moved; for a count, surplus minus shortage.
  total_value bigint not null default 0,
  -- What the form sent, to recognise the same save sent twice (ADR 0010).
  request_hash text not null,
  -- The version that this document took the place of (FR-I11).
  replaces uuid unique references public.stock_documents (id),
  void_reason text,
  voided_at timestamptz,
  voided_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id),
  constraint stock_documents_transfer check (
    (type = 'transfer') = (to_warehouse_id is not null)
    and to_warehouse_id is distinct from warehouse_id
  ),
  constraint stock_documents_reason check (
    case type
      when 'receipt' then coalesce(reason, '') in ('purchase', 'opening', 'return', 'other')
      when 'issue' then coalesce(reason, '')
        in ('use', 'damaged', 'expired', 'lost', 'supplier_return', 'other')
      else reason is null
    end
  ),
  constraint stock_documents_other_needs_note check (
    reason is distinct from 'other' or length(trim(coalesce(note, ''))) > 0
  ),
  constraint stock_documents_use_needs_department check (
    reason is distinct from 'use' or department_id is not null
  )
);

create index stock_documents_date_idx on public.stock_documents (doc_date desc);
create index stock_documents_supplier_idx on public.stock_documents (supplier_id)
  where supplier_id is not null;

create table public.stock_document_lines (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.stock_documents (id) on delete cascade,
  position smallint not null,
  item_id uuid not null references public.items (id),
  -- As written: 2 "thùng" of 24. Kept, so that a later change of the item's
  -- units does not change the document.
  unit text not null,
  factor numeric(14, 3) not null check (factor > 0),
  quantity numeric(14, 3) not null check (quantity >= 0),
  -- In the base unit; for a count, counted minus booked.
  base_quantity numeric(14, 3) not null,
  booked_quantity numeric(14, 3),
  value bigint not null default 0,
  lot_no text,
  expiry_date date,
  unique (document_id, position)
);

create index stock_document_lines_item_idx on public.stock_document_lines (item_id);

-- The ledger. `direction` is that of the document: the movements that cancel
-- a receipt are negative and still "in", so that a cancelled document leaves
-- no trace in the figures of a period.
create table public.stock_movements (
  id bigint generated always as identity primary key,
  document_id uuid not null references public.stock_documents (id),
  line_id uuid not null references public.stock_document_lines (id),
  item_id uuid not null references public.items (id),
  warehouse_id uuid not null references public.warehouses (id),
  movement_date date not null,
  direction text not null check (direction in ('in', 'out')),
  quantity numeric(14, 3) not null check (quantity <> 0),
  value bigint not null,
  lot_no text,
  expiry_date date,
  is_reversal boolean not null default false,
  created_at timestamptz not null default now()
);

create index stock_movements_item_idx
  on public.stock_movements (item_id, warehouse_id, movement_date);
create index stock_movements_date_idx on public.stock_movements (movement_date);
create index stock_movements_document_idx on public.stock_movements (document_id);

-- A purchase can also be written down as an expense, paid or still owed.
alter table public.expenses
  add column supplier_id uuid references public.suppliers (id),
  add column stock_document_id uuid references public.stock_documents (id);

create index expenses_supplier_idx on public.expenses (supplier_id)
  where supplier_id is not null;
create index expenses_stock_document_idx on public.expenses (stock_document_id)
  where stock_document_id is not null;

-- ---------------------------------------------------------------- Triggers

create function public.guard_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_value integer;
begin
  new.name := trim(new.name);
  new.base_unit := trim(new.base_unit);
  new.sku := upper(trim(new.sku));
  if new.sku = '' then
    loop
      insert into public.doc_counters as c (prefix, period, last_value)
      values ('VT', 'ALL', 1)
      on conflict (prefix, period) do update set last_value = c.last_value + 1
      returning last_value into v_value;
      new.sku := 'VT-' || lpad(v_value::text, 4, '0');
      -- Somebody may have typed this code before.
      exit when not exists (select 1 from public.items where lower(sku) = lower(new.sku));
    end loop;
  end if;
  if tg_op = 'UPDATE' and new.base_unit <> old.base_unit
     and exists (select 1 from public.stock_movements where item_id = new.id) then
    raise exception 'Không đổi được đơn vị gốc của "%": mặt hàng đã có nhập xuất.', old.name
      using errcode = 'P0001', hint = 'base_unit_in_use';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function public.guard_item() from public, anon, authenticated;

create trigger items_guard before insert or update on public.items
  for each row execute function public.guard_item();
create trigger suppliers_updated_at before update on public.suppliers
  for each row execute function public.set_updated_at();

create trigger items_audit after insert or update or delete on public.items
  for each row execute function public.audit_row();
create trigger suppliers_audit after insert or update or delete on public.suppliers
  for each row execute function public.audit_row();
create trigger item_categories_audit after insert or update or delete on public.item_categories
  for each row execute function public.audit_row();
create trigger warehouses_audit after insert or update or delete on public.warehouses
  for each row execute function public.audit_row();
create trigger stock_documents_audit
  after insert or update or delete on public.stock_documents
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------- Posting

-- "12,5 kg" for messages.
create function public.stock_quantity_text(p_quantity numeric, p_unit text)
returns text
language sql
immutable
set search_path = ''
as $$
  select replace(trim_scale(p_quantity)::text, '.', ',') || ' ' || p_unit
$$;

-- Writes the movements that take goods out of a warehouse and returns their
-- value. Without a lot, the goods that expire first leave first.
create function public.take_stock(
  p_line public.stock_document_lines,
  p_warehouse uuid,
  p_date date,
  p_quantity numeric,
  p_exact_lot boolean
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_have numeric;
  v_value bigint;
  v_left numeric := p_quantity;
  v_taken bigint := 0;
  v_take numeric;
  v_out bigint;
  v_lot record;
  v_item public.items;
begin
  select * into v_item from public.items where id = p_line.item_id;
  select coalesce(sum(quantity), 0), coalesce(sum(value), 0)::bigint
    into v_have, v_value
    from public.stock_movements
   where item_id = p_line.item_id and warehouse_id = p_warehouse;

  if v_have < p_quantity then
    raise exception '% chỉ còn % "%", không đủ để xuất %.',
      (select name from public.warehouses where id = p_warehouse),
      public.stock_quantity_text(v_have, v_item.base_unit), v_item.name,
      public.stock_quantity_text(p_quantity, v_item.base_unit)
      using errcode = 'P0001', hint = 'not_enough_stock';
  end if;

  for v_lot in
    select lot_no, expiry_date, sum(quantity) as quantity
      from public.stock_movements
     where item_id = p_line.item_id and warehouse_id = p_warehouse
       and (not p_exact_lot
            or (lot_no is not distinct from p_line.lot_no
                and expiry_date is not distinct from p_line.expiry_date))
     group by lot_no, expiry_date
    having sum(quantity) > 0
     order by expiry_date nulls last, lot_no nulls last
  loop
    exit when v_left = 0;
    v_take := least(v_lot.quantity, v_left);
    v_out := case when v_take = v_have then v_value
                  else round(v_value * v_take / v_have)::bigint end;
    insert into public.stock_movements
      (document_id, line_id, item_id, warehouse_id, movement_date, direction,
       quantity, value, lot_no, expiry_date)
    values
      (p_line.document_id, p_line.id, p_line.item_id, p_warehouse, p_date, 'out',
       -v_take, -v_out, v_lot.lot_no, v_lot.expiry_date);
    v_have := v_have - v_take;
    v_value := v_value - v_out;
    v_left := v_left - v_take;
    v_taken := v_taken + v_out;
  end loop;

  if v_left > 0 then
    raise exception 'Lô đã chọn của "%" chỉ còn %, không đủ để xuất %.',
      v_item.name,
      public.stock_quantity_text(p_quantity - v_left, v_item.base_unit),
      public.stock_quantity_text(p_quantity, v_item.base_unit)
      using errcode = 'P0001', hint = 'not_enough_stock';
  end if;
  return v_taken;
end;
$$;

-- Fails if a warehouse would have had less than nothing on any day, or a lot
-- has less than nothing now. Covers issues dated before their receipt, and
-- cancelling a receipt whose goods are gone.
create function public.assert_stock(p_items uuid[])
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_bad record;
begin
  select i.name, i.base_unit, w.name as warehouse, t.movement_date, t.running
    into v_bad
    from (
      select item_id, warehouse_id, movement_date,
             sum(sum(quantity)) over (
               partition by item_id, warehouse_id order by movement_date
             ) as running
        from public.stock_movements
       where item_id = any (p_items)
       group by item_id, warehouse_id, movement_date
    ) t
    join public.items i on i.id = t.item_id
    join public.warehouses w on w.id = t.warehouse_id
   where t.running < 0
   order by t.movement_date
   limit 1;
  if found then
    raise exception 'Không đủ hàng: ngày %, % sẽ thiếu % "%".',
      to_char(v_bad.movement_date, 'DD/MM/YYYY'), v_bad.warehouse,
      public.stock_quantity_text(-v_bad.running, v_bad.base_unit), v_bad.name
      using errcode = 'P0001', hint = 'not_enough_stock';
  end if;

  select i.name, w.name as warehouse, m.lot_no, m.expiry_date
    into v_bad
    from public.stock_movements m
    join public.items i on i.id = m.item_id
    join public.warehouses w on w.id = m.warehouse_id
   where m.item_id = any (p_items)
   group by i.name, w.name, m.item_id, m.warehouse_id, m.lot_no, m.expiry_date
  having sum(m.quantity) < 0
   limit 1;
  if found then
    raise exception 'Không đủ hàng: lô % của "%" tại % đã được xuất đi.',
      coalesce(v_bad.lot_no, 'hạn ' || to_char(v_bad.expiry_date, 'DD/MM/YYYY'), 'không ghi hạn'),
      v_bad.name, v_bad.warehouse
      using errcode = 'P0001', hint = 'not_enough_stock';
  end if;
end;
$$;

-- Writes the opposite movements of a document on its own date. With p_full the
-- goods go back at what they cost then; settle_replaced_receipt() has to
-- follow. Without it, never more value is taken than what is left.
create function public.reverse_stock_document(p_doc public.stock_documents, p_full boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_move public.stock_movements;
  v_have numeric;
  v_value bigint;
  v_back bigint;
begin
  for v_move in
    select * from public.stock_movements
     where document_id = p_doc.id and not is_reversal
       -- The two sides of a transfer are undone together, below.
       and (p_doc.type <> 'transfer' or direction = 'in')
     order by id desc
  loop
    v_back := v_move.value;
    if v_move.quantity > 0 and not p_full then
      -- Part of these goods may have left at the average cost, so what they
      -- cost may be more than what is left. Never take more than that.
      select coalesce(sum(quantity), 0), coalesce(sum(value), 0)::bigint
        into v_have, v_value
        from public.stock_movements
       where item_id = v_move.item_id and warehouse_id = v_move.warehouse_id;
      v_back := case
        when v_have <= v_move.quantity then v_value
        when v_value >= v_move.value then v_move.value
        else round(v_value * v_move.quantity / v_have)::bigint
      end;
    end if;
    insert into public.stock_movements
      (document_id, line_id, item_id, warehouse_id, movement_date, direction,
       quantity, value, lot_no, expiry_date, is_reversal)
    values
      (v_move.document_id, v_move.line_id, v_move.item_id, v_move.warehouse_id,
       v_move.movement_date, v_move.direction, -v_move.quantity, -v_back,
       v_move.lot_no, v_move.expiry_date, true);
    if p_doc.type = 'transfer' then
      -- The same value goes back, so moving goods never creates any.
      insert into public.stock_movements
        (document_id, line_id, item_id, warehouse_id, movement_date, direction,
         quantity, value, lot_no, expiry_date, is_reversal)
      values
        (v_move.document_id, v_move.line_id, v_move.item_id, p_doc.warehouse_id,
         v_move.movement_date, 'out', v_move.quantity, v_back,
         v_move.lot_no, v_move.expiry_date, true);
    end if;
  end loop;
end;
$$;

-- After a receipt was edited: goods that had already left keep the cost they
-- left with, so what is still there takes only its own share of the change.
-- Saving without a change therefore changes nothing. The difference is put on
-- the reversal of the old version, so the figures of a period still add up.
create function public.settle_replaced_receipt(p_old uuid, p_new uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  v_before numeric;
  v_gone numeric;
  v_target numeric;
begin
  for v in
    select o.item_id, o.warehouse_id, o.quantity as q, o.value as v,
           coalesce(n.quantity, 0) as q2, coalesce(n.value, 0) as v2,
           b.quantity as stock, b.value as worth
      from (select item_id, warehouse_id, sum(quantity) as quantity, sum(value) as value
              from public.stock_movements
             where document_id = p_old and not is_reversal
             group by item_id, warehouse_id) o
      left join (select item_id, warehouse_id, sum(quantity) as quantity, sum(value) as value
                   from public.stock_movements
                  where document_id = p_new
                  group by item_id, warehouse_id) n using (item_id, warehouse_id)
      join (select item_id, warehouse_id, sum(quantity) as quantity, sum(value) as value
              from public.stock_movements
             group by item_id, warehouse_id) b using (item_id, warehouse_id)
  loop
    -- In stock before the edit, and how much of this receipt was gone at least.
    v_before := v.stock + v.q - v.q2;
    v_gone := greatest(0, v.q - v_before);
    v_target := v.worth + v.v - v.v2 - (v.q - v_gone) * v.v / v.q
      + case when v.q2 = 0 then 0 else (v.q2 - v_gone) * v.v2 / v.q2 end;
    if v.stock = 0 then
      v_target := 0;
    elsif v_target < 0 then
      -- Mixed with cheaper goods: at the new price, or the average before.
      v_target := v.stock * case when v.q2 > 0 then v.v2 / v.q2
                                 else (v.worth + v.v - v.v2) / v_before end;
    end if;
    update public.stock_movements
       set value = value + round(v_target)::bigint - v.worth
     where id = (select max(id) from public.stock_movements
                  where document_id = p_old and is_reversal
                    and item_id = v.item_id and warehouse_id = v.warehouse_id);
  end loop;
end;
$$;

-- Records a document with its lines and movements, and the expense of a
-- purchase, all or nothing. Sent twice with the same id, it is recorded once.
--
-- With `replaces`, the document of that id is edited (FR-I11): it is undone and
-- the new version posted together, and its expense is kept and brought up to date.
--
-- p: {id, replaces, type, doc_date, warehouse_id, to_warehouse_id, supplier_id,
--     department_id, reason, note,
--     lines: [{item_id, unit, quantity, amount, lot_no, expiry_date, booked}],
--     expense: {status, category_id, department_id, account_id, payment_method_id}}
-- Returns {id, number, expense_number}.
create function public.post_stock_document(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doc public.stock_documents;
  v_line public.stock_document_lines;
  v_item public.items;
  v_raw record;
  v_expense jsonb := p -> 'expense';
  v_items jsonb := '[]'::jsonb;
  v_ids uuid[];
  v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_expense_number text;
  v_have numeric;
  v_value bigint;
  v_total numeric := 0;
  v_name text;
  v_old public.stock_documents;
  v_old_expense uuid;
begin
  if not public.is_manager() then
    raise exception 'Chỉ quản lý mới được lập phiếu kho.' using errcode = '42501';
  end if;

  v_doc.id := coalesce(nullif(p ->> 'id', '')::uuid, gen_random_uuid());
  v_doc.request_hash := md5(p::text);
  -- Two saves of the same form at the same moment wait for each other.
  perform pg_advisory_xact_lock(hashtextextended(v_doc.id::text, 0));
  if exists (select 1 from public.stock_documents where id = v_doc.id) then
    if not exists (
      select 1 from public.stock_documents
       where id = v_doc.id and request_hash = v_doc.request_hash
    ) then
      raise exception 'Phiếu này đã được lưu ở lần bấm trước, với nội dung trước khi bạn sửa. Đóng biểu mẫu rồi xem phiếu đó trong danh sách.'
        using errcode = 'P0001', hint = 'saved_differently';
    end if;
    return (
      select jsonb_build_object('id', d.id, 'number', d.number, 'expense_number',
               (select e.number from public.expenses e
                 where e.stock_document_id = d.id limit 1))
        from public.stock_documents d where d.id = v_doc.id
    );
  end if;

  v_doc.type := (p ->> 'type')::public.stock_document_type;
  -- A count compares with the stock of this moment.
  v_doc.doc_date := case when v_doc.type = 'count' then v_today
                         else (p ->> 'doc_date')::date end;
  v_doc.warehouse_id := (p ->> 'warehouse_id')::uuid;
  v_doc.to_warehouse_id := nullif(p ->> 'to_warehouse_id', '')::uuid;
  v_doc.supplier_id := nullif(p ->> 'supplier_id', '')::uuid;
  v_doc.department_id := nullif(p ->> 'department_id', '')::uuid;
  v_doc.reason := nullif(p ->> 'reason', '');
  v_doc.note := nullif(trim(p ->> 'note'), '');

  if v_doc.doc_date is null or v_doc.doc_date > v_today then
    raise exception 'Ngày của phiếu không được sau hôm nay.'
      using errcode = 'P0001', hint = 'future_date';
  end if;
  v_doc.replaces := nullif(p ->> 'replaces', '')::uuid;
  select * into v_old from public.stock_documents where id = v_doc.replaces;
  if exists (
    select 1 from public.warehouses
     where id in (v_doc.warehouse_id, v_doc.to_warehouse_id) and not is_active
       -- Correcting an old document does not need a new warehouse.
       and id is distinct from v_old.warehouse_id
       and id is distinct from v_old.to_warehouse_id
  ) then
    raise exception 'Kho đã chọn không còn dùng nữa.'
      using errcode = 'P0001', hint = 'warehouse_inactive';
  end if;
  if jsonb_typeof(p -> 'lines') is distinct from 'array'
     or jsonb_array_length(p -> 'lines') = 0 then
    raise exception 'Phiếu cần ít nhất một mặt hàng.'
      using errcode = 'P0001', hint = 'no_lines';
  end if;

  -- One document at a time per item, always locked in the same order.
  select array_agg(distinct id) into v_ids from (
    select (value ->> 'item_id')::uuid as id from jsonb_array_elements(p -> 'lines')
    union all
    select item_id from public.stock_document_lines where document_id = v_doc.replaces
  ) as i;
  perform 1 from public.items where id = any (v_ids) order by id for update;

  if v_doc.replaces is not null then
    select * into v_old from public.stock_documents where id = v_doc.replaces for update;
    if not found or v_old.voided_at is not null then
      raise exception 'Phiếu này vừa được sửa hoặc xóa ở nơi khác. Tải lại trang để xem bản mới nhất.'
        using errcode = 'P0001', hint = 'already_changed';
    end if;
    if v_old.type <> v_doc.type or v_old.type = 'count' then
      raise exception 'Không sửa được phiếu này. Hãy xóa rồi lập phiếu mới.'
        using errcode = 'P0001', hint = 'not_editable';
    end if;
    select id into v_old_expense from public.expenses
     where stock_document_id = v_old.id and status <> 'void'
     order by created_at limit 1;
    perform public.reverse_stock_document(v_old, v_old.type = 'receipt');
    -- A receipt may be short until its new version is in; others may not.
    if v_old.type <> 'receipt' then
      perform public.assert_stock(v_ids);
    end if;
  end if;

  v_doc.number := public.next_doc_number(
    case v_doc.type when 'receipt' then 'NK' when 'issue' then 'XK'
                    when 'transfer' then 'DC' else 'KK' end,
    v_doc.doc_date
  );
  insert into public.stock_documents
    (id, number, type, doc_date, warehouse_id, to_warehouse_id, supplier_id,
     department_id, reason, note, request_hash, replaces)
  values
    (v_doc.id, v_doc.number, v_doc.type, v_doc.doc_date, v_doc.warehouse_id,
     v_doc.to_warehouse_id, v_doc.supplier_id, v_doc.department_id, v_doc.reason,
     v_doc.note, v_doc.request_hash, v_doc.replaces);

  for v_raw in
    select value as l, ordinality as n
      from jsonb_array_elements(p -> 'lines') with ordinality
  loop
    select * into v_item from public.items where id = (v_raw.l ->> 'item_id')::uuid;
    if not found then
      raise exception 'Dòng %: không tìm thấy mặt hàng.', v_raw.n
        using errcode = 'P0001', hint = 'item_missing';
    end if;
    v_name := v_item.name;

    v_line := null;
    v_line.id := gen_random_uuid();
    v_line.document_id := v_doc.id;
    v_line.position := v_raw.n;
    v_line.item_id := v_item.id;
    v_line.unit := coalesce(nullif(trim(v_raw.l ->> 'unit'), ''), v_item.base_unit);
    v_line.quantity := (v_raw.l ->> 'quantity')::numeric;
    v_line.lot_no := nullif(trim(v_raw.l ->> 'lot_no'), '');
    v_line.expiry_date := nullif(v_raw.l ->> 'expiry_date', '')::date;
    v_line.value := 0;

    -- The factor comes from the item, never from the form.
    if lower(v_line.unit) = lower(v_item.base_unit) then
      v_line.factor := 1;
    else
      select (u ->> 'factor')::numeric into v_line.factor
        from jsonb_array_elements(v_item.units) as u
       where lower(trim(u ->> 'name')) = lower(v_line.unit);
      if v_line.factor is null then
        raise exception 'Mặt hàng "%" không có đơn vị "%". Chọn đơn vị khác, hoặc thêm đơn vị này vào mặt hàng.',
          v_name, v_line.unit using errcode = 'P0001', hint = 'unit_missing';
      end if;
    end if;
    v_line.base_quantity := round(v_line.quantity * v_line.factor, 3);
    if v_line.quantity is null or v_line.quantity < 0
       or (v_line.base_quantity <= 0 and v_doc.type <> 'count') then
      raise exception 'Số lượng của "%" phải lớn hơn 0.', v_name
        using errcode = 'P0001', hint = 'bad_quantity';
    end if;

    if v_doc.type = 'receipt' then
      if not v_item.is_active and not exists (
        select 1 from public.stock_document_lines
         where document_id = v_old.id and item_id = v_item.id
      ) then
        raise exception '"%" đã ngừng dùng, không nhập thêm được.', v_name
          using errcode = 'P0001', hint = 'item_inactive';
      end if;
      if v_item.track_expiry and v_line.expiry_date is null then
        raise exception 'Nhập hạn sử dụng của "%".', v_name
          using errcode = 'P0001', hint = 'expiry_missing';
      end if;
      v_line.value := coalesce((v_raw.l ->> 'amount')::bigint, 0);
      if v_line.value < 0 then
        raise exception 'Thành tiền của "%" không được âm.', v_name
          using errcode = 'P0001', hint = 'bad_amount';
      end if;
      insert into public.stock_document_lines select v_line.*;
      insert into public.stock_movements
        (document_id, line_id, item_id, warehouse_id, movement_date, direction,
         quantity, value, lot_no, expiry_date)
      values
        (v_doc.id, v_line.id, v_item.id, v_doc.warehouse_id, v_doc.doc_date, 'in',
         v_line.base_quantity, v_line.value, v_line.lot_no, v_line.expiry_date);
      v_items := v_items || jsonb_build_object(
        'name', left(v_name, 200), 'quantity', trim_scale(v_line.quantity),
        'unit', left(v_line.unit, 20),
        'unit_price', trim_scale(round(v_line.value / v_line.quantity, 6)));
      v_total := v_total + v_line.value;

    elsif v_doc.type in ('issue', 'transfer') then
      insert into public.stock_document_lines select v_line.*;
      v_line.value := public.take_stock(
        v_line, v_doc.warehouse_id, v_doc.doc_date, v_line.base_quantity,
        v_line.lot_no is not null or v_line.expiry_date is not null
      );
      update public.stock_document_lines set value = v_line.value where id = v_line.id;
      if v_doc.type = 'transfer' then
        insert into public.stock_movements
          (document_id, line_id, item_id, warehouse_id, movement_date, direction,
           quantity, value, lot_no, expiry_date)
        select document_id, line_id, item_id, v_doc.to_warehouse_id, movement_date,
               'in', -quantity, -value, lot_no, expiry_date
          from public.stock_movements
         where line_id = v_line.id and direction = 'out';
      end if;
      v_total := v_total + v_line.value;

    else -- count
      select coalesce(sum(quantity), 0) into v_line.booked_quantity
        from public.stock_movements
       where item_id = v_item.id and warehouse_id = v_doc.warehouse_id
         and lot_no is not distinct from v_line.lot_no
         and expiry_date is not distinct from v_line.expiry_date;
      if v_line.booked_quantity is distinct from (v_raw.l ->> 'booked')::numeric then
        raise exception 'Tồn sổ của "%" vừa đổi thành %. Đếm lại mặt hàng này rồi lưu lại.',
          v_name, public.stock_quantity_text(v_line.booked_quantity, v_item.base_unit)
          using errcode = 'P0001', hint = 'stock_changed';
      end if;
      v_line.base_quantity := v_line.base_quantity - v_line.booked_quantity;
      insert into public.stock_document_lines select v_line.*;
      if v_line.base_quantity < 0 then
        v_line.value := -public.take_stock(
          v_line, v_doc.warehouse_id, v_doc.doc_date, -v_line.base_quantity, true);
      elsif v_line.base_quantity > 0 then
        select coalesce(sum(quantity), 0), coalesce(sum(value), 0)::bigint
          into v_have, v_value
          from public.stock_movements
         where item_id = v_item.id and warehouse_id = v_doc.warehouse_id;
        if v_have = 0 then
          -- Nothing left to take an average of: the last purchase price.
          select l.base_quantity, l.value into v_have, v_value
            from public.stock_document_lines l
            join public.stock_documents d on d.id = l.document_id
           where l.item_id = v_item.id and d.type = 'receipt' and d.voided_at is null
             and l.value > 0
           order by d.doc_date desc, d.created_at desc
           limit 1;
        end if;
        v_line.value := coalesce(
          round(v_value * v_line.base_quantity / nullif(v_have, 0)), 0)::bigint;
        insert into public.stock_movements
          (document_id, line_id, item_id, warehouse_id, movement_date, direction,
           quantity, value, lot_no, expiry_date)
        values
          (v_doc.id, v_line.id, v_item.id, v_doc.warehouse_id, v_doc.doc_date, 'in',
           v_line.base_quantity, v_line.value, v_line.lot_no, v_line.expiry_date);
      end if;
      update public.stock_document_lines set value = v_line.value where id = v_line.id;
      v_total := v_total + v_line.value;
    end if;
  end loop;

  perform public.assert_stock(v_ids);
  update public.stock_documents set total_value = v_total where id = v_doc.id;
  if v_old.id is not null then
    if v_old.type = 'receipt' then
      perform public.settle_replaced_receipt(v_old.id, v_doc.id);
    end if;
    update public.stock_documents
       set void_reason = 'Đã sửa, thay bằng phiếu ' || v_doc.number,
           voided_at = now(), voided_by = auth.uid()
     where id = v_old.id;
  end if;

  if jsonb_typeof(v_expense) = 'object' then
    if v_doc.type <> 'receipt' or v_doc.reason <> 'purchase' or v_total <= 0 then
      raise exception 'Chỉ phiếu mua hàng có tiền mới ghi được khoản chi.'
        using errcode = 'P0001', hint = 'no_expense';
    end if;
    if v_expense ->> 'status' not in ('draft', 'paid') then
      raise exception 'Trạng thái khoản chi không hợp lệ.' using errcode = 'P0001';
    end if;
    if v_old_expense is not null then
      -- The same expense, so its number and history stay.
      update public.expenses
         set expense_date = v_doc.doc_date,
             category_id = (v_expense ->> 'category_id')::uuid,
             department_id = (v_expense ->> 'department_id')::uuid,
             supplier_id = v_doc.supplier_id,
             supplier_name = (select name from public.suppliers where id = v_doc.supplier_id),
             -- Words of the manager's own stay.
             description = case when description like 'Nhập kho ' || v_old.number || '%'
               then 'Nhập kho ' || v_doc.number || coalesce(': ' || v_doc.note, '')
               else description end,
             amount = v_total, items = v_items,
             status = (v_expense ->> 'status')::public.expense_status,
             account_id = nullif(v_expense ->> 'account_id', '')::uuid,
             payment_method_id = nullif(v_expense ->> 'payment_method_id', '')::uuid,
             stock_document_id = v_doc.id
       where id = v_old_expense
      returning number into v_expense_number;
    else
      insert into public.expenses
        (expense_date, category_id, department_id, supplier_id, supplier_name,
         description, amount, items, status, account_id, payment_method_id,
         stock_document_id)
      values
        (v_doc.doc_date, (v_expense ->> 'category_id')::uuid,
         (v_expense ->> 'department_id')::uuid, v_doc.supplier_id,
         (select name from public.suppliers where id = v_doc.supplier_id),
         'Nhập kho ' || v_doc.number || coalesce(': ' || v_doc.note, ''),
         v_total, v_items, (v_expense ->> 'status')::public.expense_status,
         nullif(v_expense ->> 'account_id', '')::uuid,
         nullif(v_expense ->> 'payment_method_id', '')::uuid, v_doc.id)
      returning number into v_expense_number;
    end if;
  elsif v_old_expense is not null then
    delete from public.expenses where id = v_old_expense;
  end if;

  return jsonb_build_object(
    'id', v_doc.id, 'number', v_doc.number, 'expense_number', v_expense_number);
end;
$$;

-- Cancels a posted document with the opposite movements on the same date.
-- Cancelling twice is the same as once.
create function public.void_stock_document(
  p_id uuid,
  p_reason text,
  p_delete_expense boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doc public.stock_documents;
  v_ids uuid[];
begin
  if not public.is_manager() then
    raise exception 'Chỉ quản lý mới được xóa phiếu kho.' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_reason, ''))) = 0 then
    raise exception 'Nhập lý do xóa phiếu.' using errcode = 'P0001', hint = 'no_reason';
  end if;

  -- Items first, then the document: the same order as when posting.
  select array_agg(distinct item_id) into v_ids
    from public.stock_document_lines where document_id = p_id;
  perform 1 from public.items where id = any (v_ids) order by id for update;
  select * into v_doc from public.stock_documents where id = p_id for update;
  if not found then
    raise exception 'Không tìm thấy phiếu kho.' using errcode = 'P0002';
  end if;
  if v_doc.voided_at is not null then
    return;
  end if;

  perform public.reverse_stock_document(v_doc, false);
  perform public.assert_stock(v_ids);
  update public.stock_documents
     set void_reason = trim(p_reason), voided_at = now(), voided_by = auth.uid()
   where id = p_id;
  if p_delete_expense then
    delete from public.expenses where stock_document_id = p_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------- What screens read

create view public.stock_balances
with (security_invoker = true) as
select item_id, warehouse_id, sum(quantity) as quantity, sum(value)::bigint as value
  from public.stock_movements
 group by item_id, warehouse_id
having sum(quantity) <> 0 or sum(value) <> 0;

-- Goods with a lot number or an expiry date. Quantities only: the average
-- cost belongs to the warehouse, not to a lot.
create view public.stock_lots
with (security_invoker = true) as
select item_id, warehouse_id, lot_no, expiry_date, sum(quantity) as quantity
  from public.stock_movements
 where lot_no is not null or expiry_date is not null
 group by item_id, warehouse_id, lot_no, expiry_date
having sum(quantity) > 0;

create view public.supplier_totals
with (security_invoker = true) as
select s.id as supplier_id,
       coalesce((select sum(d.total_value) from public.stock_documents d
                  where d.supplier_id = s.id and d.type = 'receipt'
                    and d.voided_at is null), 0)::bigint as purchased,
       coalesce((select sum(e.amount) from public.expenses e
                  where e.supplier_id = s.id and e.status = 'draft'), 0)::bigint as owed,
       (select min(e.expense_date) from public.expenses e
         where e.supplier_id = s.id and e.status = 'draft') as oldest_unpaid
  from public.suppliers s;

-- Opening stock, in, out and closing stock per item. For all warehouses
-- together (p_warehouse null), moving goods between them is neither in nor out.
create function public.stock_report(p_from date, p_to date, p_warehouse uuid default null)
returns table (
  item_id uuid,
  opening_quantity numeric, opening_value bigint,
  in_quantity numeric, in_value bigint,
  out_quantity numeric, out_value bigint,
  closing_quantity numeric, closing_value bigint
)
language sql
stable
set search_path = ''
as $$
  select * from (
    select m.item_id,
           coalesce(sum(m.quantity) filter (where m.movement_date < p_from), 0),
           coalesce(sum(m.value) filter (where m.movement_date < p_from), 0)::bigint,
           coalesce(sum(m.quantity) filter (where m.movement_date >= p_from and m.direction = 'in'), 0) as q_in,
           coalesce(sum(m.value) filter (where m.movement_date >= p_from and m.direction = 'in'), 0)::bigint as v_in,
           coalesce(-sum(m.quantity) filter (where m.movement_date >= p_from and m.direction = 'out'), 0) as q_out,
           coalesce(-sum(m.value) filter (where m.movement_date >= p_from and m.direction = 'out'), 0)::bigint as v_out,
           sum(m.quantity) as q_end,
           sum(m.value)::bigint as v_end
      from public.stock_movements m
      join public.stock_documents d on d.id = m.document_id
     where m.movement_date <= p_to
       and (p_warehouse is null or m.warehouse_id = p_warehouse)
       and (p_warehouse is not null or d.type <> 'transfer')
     group by m.item_id
  ) t
  where q_in <> 0 or q_out <> 0 or q_end <> 0 or v_in <> 0 or v_out <> 0 or v_end <> 0
$$;

-- Where the goods issued in a period went, by reason and department.
create function public.stock_usage(p_from date, p_to date, p_warehouse uuid default null)
returns table (reason text, department text, value bigint)
language sql
stable
set search_path = ''
as $$
  select d.reason, dep.name, -sum(m.value)::bigint
    from public.stock_movements m
    join public.stock_documents d on d.id = m.document_id
    left join public.departments dep on dep.id = d.department_id
   where d.type = 'issue' and m.movement_date between p_from and p_to
     and (p_warehouse is null or m.warehouse_id = p_warehouse)
   group by d.reason, dep.name
  having sum(m.value) <> 0
$$;

-- ---------------------------------------------------------------- Access

alter table public.warehouses enable row level security;
alter table public.item_categories enable row level security;
alter table public.suppliers enable row level security;
alter table public.items enable row level security;
alter table public.stock_documents enable row level security;
alter table public.stock_document_lines enable row level security;
alter table public.stock_movements enable row level security;

-- All staff see the stock; managers write. Documents, lines and movements
-- have no write policy: only the two functions above write them.
do $$
declare
  t text;
begin
  foreach t in array array['warehouses', 'item_categories', 'items',
                           'stock_documents', 'stock_document_lines',
                           'stock_movements'] loop
    execute format(
      'create policy "Staff read %1$s" on public.%1$I for select to authenticated using ((select public.is_staff()))', t);
  end loop;
  foreach t in array array['warehouses', 'item_categories', 'items', 'suppliers'] loop
    execute format(
      'create policy "Managers insert %1$s" on public.%1$I for insert to authenticated with check ((select public.is_manager()))', t);
    -- Only what nothing refers to can go: foreign keys refuse the rest (FR-I12).
    execute format(
      'create policy "Managers delete %1$s" on public.%1$I for delete to authenticated using ((select public.is_manager()))', t);
    execute format(
      'create policy "Managers update %1$s" on public.%1$I for update to authenticated using ((select public.is_manager())) with check ((select public.is_manager()))', t);
  end loop;
end;
$$;

create policy "Finance staff read suppliers" on public.suppliers
  for select to authenticated using ((select public.can_read_finance()));

-- Supabase may no longer grant access to new tables by itself.
revoke all on public.warehouses, public.item_categories, public.suppliers,
  public.items, public.stock_documents, public.stock_document_lines,
  public.stock_movements, public.stock_balances, public.stock_lots,
  public.supplier_totals from anon, authenticated;
grant select, insert, update, delete on public.warehouses, public.item_categories,
  public.suppliers, public.items to authenticated;
grant select on public.stock_documents, public.stock_document_lines,
  public.stock_movements, public.stock_balances, public.stock_lots,
  public.supplier_totals to authenticated;
grant all on public.warehouses, public.item_categories, public.suppliers,
  public.items, public.stock_documents, public.stock_document_lines,
  public.stock_movements to service_role;
grant select on public.stock_balances, public.stock_lots,
  public.supplier_totals to service_role;

revoke execute on function
  public.take_stock(public.stock_document_lines, uuid, date, numeric, boolean),
  public.assert_stock(uuid[]),
  public.reverse_stock_document(public.stock_documents, boolean),
  public.settle_replaced_receipt(uuid, uuid),
  public.post_stock_document(jsonb),
  public.void_stock_document(uuid, text, boolean),
  public.stock_report(date, date, uuid),
  public.stock_usage(date, date, uuid)
  from public, anon, authenticated;
grant execute on function
  public.post_stock_document(jsonb),
  public.void_stock_document(uuid, text, boolean),
  public.stock_report(date, date, uuid),
  public.stock_usage(date, date, uuid)
  to authenticated;
