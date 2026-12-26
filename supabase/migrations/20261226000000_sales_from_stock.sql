-- Goods that are sold leave the stock by themselves (FR-I15, ADR 0027): the cans and bottles
-- on a bill become one goods issue that belongs to the income.
--
-- The app says which items of the stock a bill used (`sale_items` remembers what the
-- manager chose); the document is written, changed and taken back only here, through
-- post_stock_document() and the rules of the ledger (ADR 0014).

-- ---------------------------------------------------------------- Documents of a sale

alter table public.stock_documents
  drop constraint stock_documents_reason,
  add constraint stock_documents_reason check (
    case type
      when 'receipt' then coalesce(reason, '') in ('purchase', 'opening', 'return', 'other')
      when 'issue' then coalesce(reason, '')
        in ('use', 'sale', 'damaged', 'expired', 'lost', 'supplier_return', 'other')
      else reason is null
    end
  ),
  -- The bill whose goods left with it. The document outlives a deleted income.
  add column income_id uuid references public.incomes (id) on delete set null,
  add constraint stock_documents_sale check (income_id is null or reason = 'sale');

-- A bill takes its goods once.
create unique index stock_documents_income_key on public.stock_documents (income_id)
  where income_id is not null and voided_at is null;
create index stock_documents_income_idx on public.stock_documents (income_id)
  where income_id is not null;

-- ---------------------------------------------------------------- What a sold line is

-- "Tiger bạc", "lon" on a bill is 1 of this item, "Tiger bạc", "thùng" is 24. Without an
-- item, the manager said that the line has nothing to do with the stock.
create table public.sale_items (
  -- The name and the unit as the app compares them: itemKey() of src/lib/finance/items.ts.
  key text primary key check (length(key) between 2 and 300),
  name text not null check (length(trim(name)) > 0),
  unit text not null default '',
  item_id uuid references public.items (id) on delete cascade,
  -- In the base unit of the item, for one sold.
  quantity numeric(14, 3) not null default 1 check (quantity > 0),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references public.profiles (id)
);

create index sale_items_item_idx on public.sale_items (item_id) where item_id is not null;

alter table public.app_settings
  -- Where sold goods leave from; the first warehouse in use when nobody chose.
  add column sale_warehouse_id uuid references public.warehouses (id) on delete set null,
  -- Bills before this day were sold from a stock that was not in the book yet.
  add column sale_stock_from date not null
    default (now() at time zone 'Asia/Ho_Chi_Minh')::date;

-- ---------------------------------------------------------------- Writing

-- Makes the goods issue of an income say `p_lines`: [{item_id, quantity}], in the base unit.
-- Nothing is written when it says so already; an empty list takes the goods back. Fails as
-- a whole when there is not enough of one item. Returns {id, number}, or null for no lines.
create function public.set_income_stock(p_income uuid, p_lines jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_income public.incomes;
  v_doc public.stock_documents;
  v_lines jsonb;
  v_posted jsonb;
begin
  if not public.is_manager() then
    raise exception 'Chỉ quản lý mới được trừ kho.' using errcode = '42501';
  end if;
  -- Two saves of the same income wait for each other.
  select * into v_income from public.incomes where id = p_income for update;
  if not found or v_income.voided_at is not null then
    raise exception 'Khoản thu này vừa bị xóa ở nơi khác.'
      using errcode = 'P0001', hint = 'income_missing';
  end if;
  select * into v_doc from public.stock_documents
   where income_id = p_income and voided_at is null;

  -- Two lines of a bill can be the same item.
  select coalesce(jsonb_agg(jsonb_build_object('item_id', item_id, 'quantity', quantity)
                            order by item_id), '[]'::jsonb)
    into v_lines
    from (select (value ->> 'item_id')::uuid as item_id,
                 round(sum((value ->> 'quantity')::numeric), 3) as quantity
            from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb))
           group by 1) l;

  if jsonb_array_length(v_lines) = 0 then
    if v_doc.id is not null then
      perform public.void_stock_document(
        v_doc.id, 'Khoản thu ' || v_income.number || ' không còn món trừ kho');
    end if;
    return null;
  end if;

  if v_doc.id is not null and v_doc.doc_date = v_income.income_date and not exists (
    select 1
      from (select item_id, sum(base_quantity) as quantity
              from public.stock_document_lines
             where document_id = v_doc.id group by item_id) o
      full join (select (value ->> 'item_id')::uuid as item_id,
                        (value ->> 'quantity')::numeric as quantity
                   from jsonb_array_elements(v_lines)) n using (item_id)
     where o.quantity is distinct from n.quantity
  ) then
    return jsonb_build_object('id', v_doc.id, 'number', v_doc.number);
  end if;

  v_posted := public.post_stock_document(jsonb_strip_nulls(jsonb_build_object(
    'type', 'issue',
    'reason', 'sale',
    'doc_date', v_income.income_date,
    -- An edited bill took its goods from where it took them the first time.
    'warehouse_id', coalesce(
      v_doc.warehouse_id,
      (select s.sale_warehouse_id from public.app_settings s
         join public.warehouses w on w.id = s.sale_warehouse_id and w.is_active
        where s.id = 1),
      (select id from public.warehouses where is_active order by sort_order, name limit 1)),
    'replaces', v_doc.id,
    'note', 'Bán hàng, khoản thu ' || v_income.number,
    'lines', v_lines)));
  update public.stock_documents set income_id = p_income
   where id = (v_posted ->> 'id')::uuid and income_id is null;
  return jsonb_build_object('id', v_posted ->> 'id', 'number', v_posted ->> 'number');
end;
$$;

-- Deleting an income puts its goods back, whoever deletes it and from where.
create function public.return_income_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doc public.stock_documents;
begin
  -- Items first, then the document: the same order as when posting.
  perform 1 from public.items i
   where i.id in (select l.item_id
                    from public.stock_document_lines l
                    join public.stock_documents d on d.id = l.document_id
                   where d.income_id = old.id and d.voided_at is null)
   order by i.id for update;
  select * into v_doc from public.stock_documents
   where income_id = old.id and voided_at is null for update;
  if found then
    perform public.reverse_stock_document(v_doc, false);
    update public.stock_documents
       set void_reason = 'Đã xóa khoản thu ' || old.number,
           voided_at = now(), voided_by = auth.uid()
     where id = v_doc.id;
  end if;
  return old;
end;
$$;

create trigger incomes_return_stock before delete on public.incomes
  for each row execute function public.return_income_stock();

-- A new version of a document (FR-I11) belongs to the same bill.
create function public.keep_income_of_document()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.stock_documents set income_id = new.income_id
   where replaces = new.id and voided_at is null and reason = 'sale';
  return null;
end;
$$;

create trigger stock_documents_keep_income after update of voided_at on public.stock_documents
  for each row
  when (old.voided_at is null and new.voided_at is not null and new.income_id is not null)
  execute function public.keep_income_of_document();

create trigger sale_items_updated_at before update on public.sale_items
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- Access

alter table public.sale_items enable row level security;

create policy "Finance staff read sale_items" on public.sale_items
  for select to authenticated using ((select public.can_read_finance()));
create policy "Managers insert sale_items" on public.sale_items
  for insert to authenticated with check ((select public.is_manager()));
create policy "Managers update sale_items" on public.sale_items
  for update to authenticated
  using ((select public.is_manager())) with check ((select public.is_manager()));
create policy "Managers delete sale_items" on public.sale_items
  for delete to authenticated using ((select public.is_manager()));

revoke all on public.sale_items from anon, authenticated;
grant select, insert, update, delete on public.sale_items to authenticated;
grant all on public.sale_items to service_role;

revoke execute on function
  public.set_income_stock(uuid, jsonb),
  public.return_income_stock(),
  public.keep_income_of_document()
  from public, anon, authenticated;
grant execute on function public.set_income_stock(uuid, jsonb) to authenticated;
