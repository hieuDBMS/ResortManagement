-- Options of each dish (FR-Q16, ADR 0022): a dish has its own groups of choices (size,
-- spice level, ice, sugar, extras), set by a manager. A group is required or optional and
-- takes from `min` to `max` choices; a choice may add to the price. The guest's phone
-- sends only the ids of the choices: place_menu_order() checks them against the dish and
-- takes names and prices from the menu, as it does for the dishes.
--
-- [{"id": "spice", "name": {"vi": "Độ cay", ...}, "min": 0, "max": 1,
--   "choices": [{"id": "less", "name": {"vi": "Ít cay", ...}, "price": 0}, ...]}]

create function public.is_menu_options(p_options jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_group jsonb;
  v_choice jsonb;
  v_groups text[] := '{}';
  v_choices text[];
begin
  if jsonb_typeof(p_options) is distinct from 'array' or jsonb_array_length(p_options) > 8 then
    return false;
  end if;
  for v_group in select value from jsonb_array_elements(p_options) loop
    if jsonb_typeof(v_group) <> 'object'
      or jsonb_typeof(v_group->'id') is distinct from 'string'
      or (v_group->>'id') !~ '^[a-z0-9_-]{1,24}$'
      or (v_group->>'id') = any (v_groups)
      or jsonb_typeof(v_group->'name') is distinct from 'object'
      or not public.is_menu_text(v_group->'name', true)
      or jsonb_typeof(v_group->'min') is distinct from 'number'
      or jsonb_typeof(v_group->'max') is distinct from 'number'
      or (v_group->>'min') !~ '^[0-9]{1,2}$'
      or (v_group->>'max') !~ '^[0-9]{1,2}$'
      or jsonb_typeof(v_group->'choices') is distinct from 'array'
      or jsonb_array_length(v_group->'choices') not between 1 and 20
    then
      return false;
    end if;
    if (v_group->>'max')::integer < 1
      or (v_group->>'min')::integer > (v_group->>'max')::integer
      or (v_group->>'max')::integer > jsonb_array_length(v_group->'choices')
    then
      return false;
    end if;
    v_groups := v_groups || (v_group->>'id');
    v_choices := '{}';
    for v_choice in select value from jsonb_array_elements(v_group->'choices') loop
      if jsonb_typeof(v_choice) <> 'object'
        or jsonb_typeof(v_choice->'id') is distinct from 'string'
        or (v_choice->>'id') !~ '^[a-z0-9_-]{1,24}$'
        or (v_choice->>'id') = any (v_choices)
        or jsonb_typeof(v_choice->'name') is distinct from 'object'
        or not public.is_menu_text(v_choice->'name', true)
        or jsonb_typeof(v_choice->'price') is distinct from 'number'
        -- A choice adds from 0 to 10 million đồng: the dish's price is its cheapest form.
        or (v_choice->>'price') !~ '^[0-9]{1,8}$'
        or (v_choice->>'price')::integer > 10000000
      then
        return false;
      end if;
      v_choices := v_choices || (v_choice->>'id');
    end loop;
  end loop;
  return true;
end;
$$;

alter table public.menu_items
  add column options jsonb not null default '[]' check (public.is_menu_options(options));

-- The choices a guest asked for on one line, as the order keeps them: in the order of the
-- dish's groups, with their ids, the names in Vietnamese for the kitchen and in the
-- guest's language, and the price each adds. `p_wanted` is ["<group id>/<choice id>", ...].
-- A choice the dish no longer has, or a required group left empty, is "options_changed":
-- the guest's page shows the dish as it is now.
create function public.menu_line_choices(p_options jsonb, p_wanted jsonb, p_language text)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_wanted text[];
  v_group jsonb;
  v_choice jsonb;
  v_taken integer;
  v_out jsonb := '[]';
begin
  if p_wanted is null or p_wanted = 'null'::jsonb then
    p_wanted := '[]';
  end if;
  if jsonb_typeof(p_wanted) <> 'array' or jsonb_array_length(p_wanted) > 60
    or exists (select 1 from jsonb_array_elements(p_wanted) w where jsonb_typeof(w) <> 'string')
  then
    raise exception 'Order lines are not valid' using errcode = 'P0001', hint = 'lines_invalid';
  end if;
  select coalesce(array_agg(distinct w), '{}') into v_wanted
    from jsonb_array_elements_text(p_wanted) w;
  if cardinality(v_wanted) <> jsonb_array_length(p_wanted) then
    raise exception 'Order lines are not valid' using errcode = 'P0001', hint = 'lines_invalid';
  end if;

  -- Every choice asked for is one of the dish's.
  if exists (
    select 1 from unnest(v_wanted) w
     where not exists (
       select 1 from jsonb_array_elements(p_options) g, jsonb_array_elements(g->'choices') c
        where (g->>'id') || '/' || (c->>'id') = w)
  ) then
    raise exception 'The options of a dish have changed' using errcode = 'P0001', hint = 'options_changed';
  end if;

  for v_group in select value from jsonb_array_elements(p_options) loop
    v_taken := 0;
    for v_choice in select value from jsonb_array_elements(v_group->'choices') loop
      if ((v_group->>'id') || '/' || (v_choice->>'id')) = any (v_wanted) then
        v_taken := v_taken + 1;
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          -- What the guest's phone sends, so that "order again" asks for the same.
          'key', (v_group->>'id') || '/' || (v_choice->>'id'),
          'group_vi', v_group->'name'->>'vi',
          'name_vi', v_choice->'name'->>'vi',
          'name', coalesce(nullif(v_choice->'name'->>p_language, ''),
                           nullif(v_choice->'name'->>'en', ''), v_choice->'name'->>'vi'),
          'price', (v_choice->>'price')::integer
        ));
      end if;
    end loop;
    if v_taken not between (v_group->>'min')::integer and (v_group->>'max')::integer then
      raise exception 'The options of a dish have changed' using errcode = 'P0001', hint = 'options_changed';
    end if;
  end loop;
  return v_out;
end;
$$;

revoke execute on function public.menu_line_choices(jsonb, jsonb, text) from public, anon;
grant execute on function public.menu_line_choices(jsonb, jsonb, text) to authenticated, service_role;

-- The same function as before, with the dish's choices: a line keeps them, its price is
-- the dish's and what its choices add, and the total is worked out from that. Errors carry
-- a hint the guest's page translates: place_unknown, ordering_closed, too_many,
-- lines_invalid, item_unavailable, options_changed.
create or replace function public.place_menu_order(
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
  v_total bigint;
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
        or (l ? 'choices' and jsonb_typeof(l->'choices') not in ('array', 'null'))
        -- The requests of the first menu, still sent by a cart kept from before FR-Q16.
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
           'price', i.price + x.extra,
           'options', coalesce(l.value->'options', '[]'::jsonb),
           'choices', x.choices,
           'note', nullif(trim(coalesce(l.value->>'note', '')), '')
         ) order by l.ordinality),
         sum((i.price + x.extra)::bigint * (l.value->>'quantity')::integer),
         count(*)
    into v_lines, v_total, v_wanted
    from jsonb_array_elements(p_lines) with ordinality l
    join public.menu_items i on i.id = (l.value->>'item_id')::uuid
    cross join lateral (
      select c.choices,
             coalesce((select sum((e->>'price')::integer) from jsonb_array_elements(c.choices) e), 0)
               as extra
        from (select public.menu_line_choices(i.options, l.value->'choices', v_language) as choices) c
    ) x
   where i.is_active and i.is_available
     and exists (select 1 from public.menu_categories c where c.id = i.category_id and c.is_active);
  if coalesce(v_wanted, 0) <> jsonb_array_length(p_lines) then
    raise exception 'A dish is not available' using errcode = 'P0001', hint = 'item_unavailable';
  end if;
  if v_total > 2000000000 then
    raise exception 'Order lines are not valid' using errcode = 'P0001', hint = 'lines_invalid';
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
       v_total::integer, nullif(left(trim(coalesce(p_note, '')), 300), ''),
       nullif(left(trim(coalesce(p_guest_name, '')), 40), ''), v_language,
       case when p_currency ~ '^[A-Z]{3}$' then p_currency end)
    returning o.id, o.number, o.total, o.status;
end;
$$;

-- ------------------------------------------------------------------ The printed menu

-- The restaurant's dishes (FR-Q14) start with the choices guests ask for most, named in
-- every language of the menu (FR-Q04). Only free choices: prices are the manager's to set.
-- Managers change them on /menu afterwards.
do $do$
declare
  v_spice jsonb := $j${"id": "spice", "min": 0, "max": 1,
    "name": {"vi":"Độ cay","en":"Spice level","ko":"맵기","ja":"辛さ","zh":"辣度","km":"កម្រិតហឹរ","th":"ระดับความเผ็ด","fr":"Piquant","de":"Schärfe","es":"Nivel de picante","it":"Piccantezza","ru":"Острота","id":"Tingkat pedas","ms":"Tahap pedas","lo":"ລະດັບຄວາມເຜັດ","hi":"तीखापन","pt":"Nível de pimenta","nl":"Pittigheid","tl":"Anghang","tr":"Acılık"},
    "choices": [
      {"id": "less", "price": 0, "name": {"vi":"Ít cay","en":"Less spicy","ko":"덜 맵게","ja":"辛さ控えめ","zh":"少辣","km":"ហឹរតិច","th":"เผ็ดน้อย","fr":"Peu épicé","de":"Weniger scharf","es":"Poco picante","it":"Poco piccante","ru":"Менее острое","id":"Kurang pedas","ms":"Kurang pedas","lo":"ເຜັດໜ້ອຍ","hi":"कम तीखा","pt":"Pouca pimenta","nl":"Minder pittig","tl":"Kaunting anghang","tr":"Az acılı"}},
      {"id": "none", "price": 0, "name": {"vi":"Không cay","en":"Not spicy","ko":"안 맵게","ja":"辛さなし","zh":"不辣","km":"មិនហឹរ","th":"ไม่เผ็ด","fr":"Pas épicé","de":"Nicht scharf","es":"Sin picante","it":"Non piccante","ru":"Не острое","id":"Tidak pedas","ms":"Tidak pedas","lo":"ບໍ່ເຜັດ","hi":"बिना तीखा","pt":"Sem pimenta","nl":"Niet pittig","tl":"Hindi maanghang","tr":"Acısız"}},
      {"id": "extra", "price": 0, "name": {"vi":"Cay nhiều","en":"Extra spicy","ko":"더 맵게","ja":"辛め","zh":"多辣","km":"ហឹរខ្លាំង","th":"เผ็ดมาก","fr":"Très épicé","de":"Extra scharf","es":"Muy picante","it":"Extra piccante","ru":"Поострее","id":"Ekstra pedas","ms":"Lebih pedas","lo":"ເຜັດຫຼາຍ","hi":"ज़्यादा तीखा","pt":"Bem picante","nl":"Extra pittig","tl":"Mas maanghang","tr":"Ekstra acılı"}}
    ]}$j$;
  v_without jsonb := $j${"id": "requests", "min": 0, "max": 2,
    "name": {"vi":"Yêu cầu","en":"Requests","ko":"요청 사항","ja":"ご要望","zh":"特别要求","km":"សំណើ","th":"คำขอพิเศษ","fr":"Demandes","de":"Wünsche","es":"Peticiones","it":"Richieste","ru":"Пожелания","id":"Permintaan","ms":"Permintaan","lo":"ຄວາມຕ້ອງການ","hi":"अनुरोध","pt":"Pedidos especiais","nl":"Wensen","tl":"Mga hiling","tr":"İstekler"},
    "choices": [
      {"id": "no-onion", "price": 0, "name": {"vi":"Không hành","en":"No onion","ko":"양파 빼기","ja":"ねぎ抜き","zh":"不要葱","km":"កុំដាក់ខ្ទឹម","th":"ไม่ใส่หอม","fr":"Sans oignon","de":"Ohne Zwiebeln","es":"Sin cebolla","it":"Senza cipolla","ru":"Без лука","id":"Tanpa bawang","ms":"Tanpa bawang","lo":"ບໍ່ໃສ່ຜັກບົ່ວ","hi":"बिना प्याज़","pt":"Sem cebola","nl":"Zonder ui","tl":"Walang sibuyas","tr":"Soğansız"}},
      {"id": "no-coriander", "price": 0, "name": {"vi":"Không ngò","en":"No coriander","ko":"고수 빼기","ja":"パクチー抜き","zh":"不要香菜","km":"កុំដាក់វល្លិ៍ជី","th":"ไม่ใส่ผักชี","fr":"Sans coriandre","de":"Ohne Koriander","es":"Sin cilantro","it":"Senza coriandolo","ru":"Без кинзы","id":"Tanpa ketumbar","ms":"Tanpa daun ketumbar","lo":"ບໍ່ໃສ່ຜັກຫອມປ້ອມ","hi":"बिना धनिया","pt":"Sem coentro","nl":"Zonder koriander","tl":"Walang wansoy","tr":"Kişnişsiz"}}
    ]}$j$;
  v_ice jsonb := $j${"id": "ice", "min": 0, "max": 1,
    "name": {"vi":"Đá","en":"Ice","ko":"얼음","ja":"氷","zh":"冰","km":"ទឹកកក","th":"น้ำแข็ง","fr":"Glaçons","de":"Eis","es":"Hielo","it":"Ghiaccio","ru":"Лёд","id":"Es","ms":"Ais","lo":"ນ້ຳກ້ອນ","hi":"बर्फ़","pt":"Gelo","nl":"IJs","tl":"Yelo","tr":"Buz"},
    "choices": [
      {"id": "less", "price": 0, "name": {"vi":"Ít đá","en":"Less ice","ko":"얼음 적게","ja":"氷少なめ","zh":"少冰","km":"ទឹកកកតិច","th":"น้ำแข็งน้อย","fr":"Peu de glaçons","de":"Wenig Eis","es":"Poco hielo","it":"Poco ghiaccio","ru":"Меньше льда","id":"Sedikit es","ms":"Kurang ais","lo":"ນ້ຳກ້ອນໜ້ອຍ","hi":"कम बर्फ़","pt":"Pouco gelo","nl":"Weinig ijs","tl":"Kaunting yelo","tr":"Az buzlu"}},
      {"id": "none", "price": 0, "name": {"vi":"Không đá","en":"No ice","ko":"얼음 빼기","ja":"氷なし","zh":"去冰","km":"កុំដាក់ទឹកកក","th":"ไม่ใส่น้ำแข็ง","fr":"Sans glaçons","de":"Ohne Eis","es":"Sin hielo","it":"Senza ghiaccio","ru":"Без льда","id":"Tanpa es","ms":"Tanpa ais","lo":"ບໍ່ໃສ່ນ້ຳກ້ອນ","hi":"बिना बर्फ़","pt":"Sem gelo","nl":"Zonder ijs","tl":"Walang yelo","tr":"Buzsuz"}},
      {"id": "aside", "price": 0, "name": {"vi":"Đá để riêng","en":"Ice on the side","ko":"얼음 따로","ja":"氷は別で","zh":"冰块另放","km":"ទឹកកកដាក់ដោយឡែក","th":"แยกน้ำแข็ง","fr":"Glaçons à part","de":"Eis separat","es":"Hielo aparte","it":"Ghiaccio a parte","ru":"Лёд отдельно","id":"Es terpisah","ms":"Ais berasingan","lo":"ແຍກນ້ຳກ້ອນ","hi":"बर्फ़ अलग से","pt":"Gelo à parte","nl":"IJs apart","tl":"Hiwalay ang yelo","tr":"Buz ayrı"}}
    ]}$j$;
  v_sugar jsonb := $j${"id": "sugar", "min": 0, "max": 1,
    "name": {"vi":"Đường","en":"Sugar","ko":"당도","ja":"甘さ","zh":"甜度","km":"ស្ករ","th":"ความหวาน","fr":"Sucre","de":"Zucker","es":"Azúcar","it":"Zucchero","ru":"Сахар","id":"Gula","ms":"Gula","lo":"ນ້ຳຕານ","hi":"चीनी","pt":"Açúcar","nl":"Suiker","tl":"Asukal","tr":"Şeker"},
    "choices": [
      {"id": "less", "price": 0, "name": {"vi":"Ít đường","en":"Less sugar","ko":"설탕 적게","ja":"砂糖控えめ","zh":"少糖","km":"ស្ករតិច","th":"หวานน้อย","fr":"Moins sucré","de":"Weniger Zucker","es":"Menos azúcar","it":"Meno zucchero","ru":"Меньше сахара","id":"Kurangi gula","ms":"Kurang gula","lo":"ນ້ຳຕານໜ້ອຍ","hi":"कम चीनी","pt":"Menos açúcar","nl":"Minder suiker","tl":"Kaunting asukal","tr":"Az şekerli"}},
      {"id": "none", "price": 0, "name": {"vi":"Không đường","en":"No sugar","ko":"설탕 없이","ja":"砂糖なし","zh":"无糖","km":"គ្មានស្ករ","th":"ไม่หวาน","fr":"Sans sucre","de":"Ohne Zucker","es":"Sin azúcar","it":"Senza zucchero","ru":"Без сахара","id":"Tanpa gula","ms":"Tanpa gula","lo":"ບໍ່ໃສ່ນ້ຳຕານ","hi":"बिना चीनी","pt":"Sem açúcar","nl":"Zonder suiker","tl":"Walang asukal","tr":"Şekersiz"}}
    ]}$j$;
  -- Iced first: in the south of Vietnam most coffee is drunk with ice, so it is chosen
  -- for the guest, who can change it.
  v_temperature jsonb := $j${"id": "temperature", "min": 1, "max": 1,
    "name": {"vi":"Nóng hay đá","en":"Hot or iced","ko":"핫 또는 아이스","ja":"ホットかアイス","zh":"热饮或冰饮","km":"ក្តៅ ឬ ទឹកកក","th":"ร้อนหรือเย็น","fr":"Chaud ou glacé","de":"Heiß oder mit Eis","es":"Caliente o con hielo","it":"Caldo o con ghiaccio","ru":"Горячий или со льдом","id":"Panas atau dingin","ms":"Panas atau ais","lo":"ຮ້ອນ ຫຼື ເຢັນ","hi":"गरम या ठंडा","pt":"Quente ou gelado","nl":"Warm of met ijs","tl":"Mainit o may yelo","tr":"Sıcak mı buzlu mu"},
    "choices": [
      {"id": "iced", "price": 0, "name": {"vi":"Đá","en":"Iced","ko":"아이스","ja":"アイス","zh":"冰","km":"ដាក់ទឹកកក","th":"เย็น","fr":"Glacé","de":"Mit Eis","es":"Con hielo","it":"Con ghiaccio","ru":"Со льдом","id":"Pakai es","ms":"Ais","lo":"ເຢັນ","hi":"ठंडा","pt":"Gelado","nl":"Met ijs","tl":"May yelo","tr":"Buzlu"}},
      {"id": "hot", "price": 0, "name": {"vi":"Nóng","en":"Hot","ko":"핫","ja":"ホット","zh":"热","km":"ក្តៅ","th":"ร้อน","fr":"Chaud","de":"Heiß","es":"Caliente","it":"Caldo","ru":"Горячий","id":"Panas","ms":"Panas","lo":"ຮ້ອນ","hi":"गरम","pt":"Quente","nl":"Warm","tl":"Mainit","tr":"Sıcak"}}
    ]}$j$;
  v_glass jsonb := $j${"id": "serving", "min": 0, "max": 1,
    "name": {"vi":"Phục vụ","en":"Serving","ko":"서빙","ja":"提供方法","zh":"上桌方式","km":"របៀបបម្រើ","th":"การเสิร์ฟ","fr":"Service","de":"Servieren","es":"Servicio","it":"Servizio","ru":"Подача","id":"Penyajian","ms":"Hidangan","lo":"ການເສີບ","hi":"परोसना","pt":"Serviço","nl":"Opdienen","tl":"Paghahain","tr":"Servis"},
    "choices": [
      {"id": "ice-glass", "price": 0, "name": {"vi":"Kèm ly đá","en":"With a glass of ice","ko":"얼음컵 함께","ja":"氷入りグラス付き","zh":"配冰杯","km":"ជាមួយកែវទឹកកក","th":"พร้อมแก้วน้ำแข็ง","fr":"Avec un verre de glaçons","de":"Mit einem Glas Eis","es":"Con vaso de hielo","it":"Con bicchiere di ghiaccio","ru":"Со стаканом льда","id":"Dengan gelas es","ms":"Dengan gelas ais","lo":"ພ້ອມຈອກນ້ຳກ້ອນ","hi":"बर्फ़ वाले गिलास के साथ","pt":"Com copo de gelo","nl":"Met een glas ijs","tl":"May basong may yelo","tr":"Buzlu bardakla"}}
    ]}$j$;
begin
  -- Dishes cooked with chili. "ớt chuông" is a bell pepper: not hot.
  update public.menu_items i
     set options = options || jsonb_build_array(v_spice)
    from public.menu_categories c
   where c.id = i.category_id and i.options = '[]'
     and c.name->>'vi' in ('Heo', 'Cá', 'Gà', 'Bò', 'Mực', 'Canh', 'Trứng', 'Lẩu', 'Món chay')
     and ('spicy' = any (i.tags) or (i.name->>'vi') ~* '(muối ớt|sả ớt|ớt hiểm|sate)');

  -- Cooked dishes: onion and coriander are what guests most often leave out.
  update public.menu_items i
     set options = options || jsonb_build_array(v_without)
    from public.menu_categories c
   where c.id = i.category_id
     and not (i.options @> jsonb_build_array(jsonb_build_object('id', 'requests')))
     and c.name->>'vi' in ('Heo', 'Cá', 'Gà', 'Bò', 'Mực', 'Canh', 'Trứng', 'Lẩu', 'Món chay');

  -- Juices and sodas: ice and sugar. A fresh coconut comes as it is.
  update public.menu_items i
     set options = jsonb_build_array(v_ice, v_sugar)
    from public.menu_categories c
   where c.id = i.category_id and i.options = '[]'
     and c.name->>'vi' in ('Nước ép', 'Soda')
     and i.name->>'vi' <> 'Dừa tươi';

  update public.menu_items i
     set options = jsonb_build_array(v_temperature, v_sugar)
    from public.menu_categories c
   where c.id = i.category_id and i.options = '[]' and c.name->>'vi' = 'Cà phê';

  -- A can of beer, not a case of 24.
  update public.menu_items i
     set options = jsonb_build_array(v_glass)
    from public.menu_categories c
   where c.id = i.category_id and i.options = '[]' and c.name->>'vi' = 'Bia'
     and i.name->>'vi' like '%(lon)';
end;
$do$;

-- ------------------------------------------------------------------ The guest's orders

-- A guest looks back at what they ordered (FR-Q17): the same function, with the dishes,
-- their choices and notes, the total and why an order was cancelled. Still only orders of
-- the same QR code, from the last 24 hours, whose ids the guest's phone keeps.
drop function public.menu_order_status(text, uuid[]);

create function public.menu_order_status(p_token text, p_ids uuid[])
returns table (
  id uuid,
  number integer,
  status public.menu_order_status,
  created_at timestamptz,
  total integer,
  lines jsonb,
  note text,
  guest_name text,
  cancel_reason text
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.number, o.status, o.created_at, o.total, o.lines, o.note, o.guest_name,
         o.cancel_reason
    from public.menu_orders o
    join public.menu_places p on p.id = o.place_id
   where p.token = p_token
     and o.id = any (p_ids[1:20])
     and o.created_at > now() - interval '24 hours'
   order by o.created_at desc
$$;

revoke execute on function public.menu_order_status(text, uuid[]) from public;
grant execute on function public.menu_order_status(text, uuid[])
  to anon, authenticated, service_role;
