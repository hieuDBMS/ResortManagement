// End-to-end check of the QR menu (FR-Q01–Q14, ADR 0021) against the real
// Supabase project in .env.local:
//
//   npm run test:e2e:menu
//
// Guests are anonymous clients with the publishable key, as on a phone; staff are
// throw-away accounts (e2e-*@example.com) signed in with a password, so RLS, the
// functions' checks, Realtime and Storage run for real. 150 guests order at the
// same time from 10 tables (FR-Q13).
//
// Test tables and rooms are named "E2E-<run>-…". At the end, also when a check
// fails, the script deletes their orders, the places, their audit rows, the test
// picture and the accounts, opens ordering again and puts back every dish it
// marked sold out, then checks that nothing is left.
//
// Needs the migrations applied (npm run db:push) and NEXT_PUBLIC_SUPABASE_URL,
// NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY in .env.local.

import { randomUUID } from "node:crypto";

import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secretKey = process.env.SUPABASE_SECRET_KEY;
if (!url || !publishableKey || !secretKey) {
  console.error(
    "Thiếu NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY hoặc SUPABASE_SECRET_KEY trong .env.local",
  );
  process.exit(1);
}

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, secretKey, options);
const guest = () => createClient(url, publishableKey, options);
const run = Date.now().toString(36);
const PREFIX = `E2E-${run}`;
const password = "E2e-matkhau-123";
const LANGUAGES =
  "vi en ko ja zh km th fr de es it ru id ms lo hi pt nl tl tr".split(" ");

const users = [];
const placeIds = [];
const soldOut = new Set();
let picture = null;
let failures = 0;
let checks = 0;

function check(name, ok, detail = "") {
  checks += 1;
  console.log(
    `${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `  (${detail})`}`,
  );
  if (!ok) failures += 1;
}

const show = (value) => JSON.stringify(value);

async function createStaff(label, role) {
  const email = `e2e-${run}-${label}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `E2E ${label}` },
  });
  if (error) throw new Error(`createUser ${label}: ${error.message}`);
  users.push(data.user.id);
  const { error: roleError } = await admin
    .from("profiles")
    .update({ role })
    .eq("id", data.user.id);
  if (roleError) throw new Error(`set role ${label}: ${roleError.message}`);
  const client = createClient(url, publishableKey, options);
  const { error: signInError } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (signInError) throw new Error(`sign in ${label}: ${signInError.message}`);
  return client;
}

/** Sends an order as a guest; returns { data, hint, error }. */
async function order(token, lines, extra = {}) {
  const { data, error } = await (extra.client ?? guest()).rpc(
    "place_menu_order",
    {
      p_token: token,
      p_request_id: extra.requestId ?? randomUUID(),
      p_lines: lines,
      p_note: extra.note ?? null,
      p_language: extra.language ?? "en",
      p_currency: extra.currency ?? null,
      p_guest_name: extra.name ?? null,
    },
  );
  return { data: data?.[0] ?? null, hint: error?.hint ?? null, error };
}

async function addPlaces(manager, kind, labels) {
  const { data, error } = await manager
    .from("menu_places")
    .insert(labels.map((label) => ({ kind, label: `${PREFIX}-${label}` })))
    .select("id, token, label, kind");
  if (error) throw new Error(`add places: ${error.message}`);
  placeIds.push(...data.map((p) => p.id));
  return data;
}

async function main() {
  // ------------------------------------------------------------- the menu
  const anon = guest();
  const { data: categories, error: categoryError } = await anon
    .from("menu_categories")
    .select("id, name, is_active");
  const { data: items, error: itemError } = await anon
    .from("menu_items")
    .select("id, name, price, is_available, is_active, category_id, tags");
  check(
    "a guest reads the menu without an account",
    !categoryError && !itemError,
    categoryError?.message ?? itemError?.message,
  );
  check(
    "the printed menu is there: 14 categories, 81 dishes",
    categories?.length === 14 && items?.length === 81,
    `${categories?.length} / ${items?.length}`,
  );
  const missing = [...(categories ?? []), ...(items ?? [])].flatMap((row) =>
    LANGUAGES.filter((code) => !row.name?.[code]?.trim()).map(
      (code) => `${row.name.vi}:${code}`,
    ),
  );
  check(
    "every dish and category has all 20 languages",
    missing.length === 0,
    missing.slice(0, 5).join(", "),
  );
  check(
    "every dish is available and has a price",
    items.every((i) => i.is_available && i.is_active && i.price > 0),
  );
  const byName = (vi) => items.find((i) => i.name.vi === vi);
  const pork = byName("Ba rọi kho");
  const coffee = byName("Cà phê đen");
  const hotpot = byName("Lẩu mắm");
  check(
    "printed prices",
    pork?.price === 150000 &&
      coffee?.price === 20000 &&
      hotpot?.price === 449000,
  );

  for (const table of ["menu_places", "menu_orders", "menu_settings"]) {
    const { data, error } = await anon.from(table).select("*").limit(1);
    check(
      `a guest cannot read ${table}`,
      Boolean(error) || data.length === 0,
      show(data),
    );
  }
  {
    const { error } = await anon
      .from("menu_items")
      .update({ price: 1 })
      .eq("id", pork.id);
    const { data: after } = await admin
      .from("menu_items")
      .select("price")
      .eq("id", pork.id)
      .single();
    check(
      "a guest cannot change a price",
      Boolean(error) || after.price === 150000,
    );
  }

  // ------------------------------------------------------------- staff
  const manager = await createStaff("manager", "manager");
  const reception = await createStaff("reception", "receptionist");
  const reception2 = await createStaff("reception2", "receptionist");
  const housekeeping = await createStaff("housekeeping", "housekeeping");
  const director = await createStaff("director", "director");

  {
    const { error } = await reception
      .from("menu_places")
      .insert({ kind: "table", label: `${PREFIX}-reception` });
    check("only a manager adds tables and rooms", Boolean(error));
  }
  const [table1, room1] = [
    ...(await addPlaces(manager, "table", ["1"])),
    ...(await addPlaces(manager, "room", ["101"])),
  ];
  check(
    "a new place gets a 32-character code",
    /^[0-9a-f]{32}$/.test(table1.token) && table1.token !== room1.token,
  );
  {
    const { error } = await manager
      .from("menu_places")
      .insert({ kind: "table", label: `${PREFIX}-1` });
    check("the same table cannot be added twice", Boolean(error));
  }
  {
    const { data } = await anon.rpc("menu_place", { p_token: table1.token });
    check(
      "the QR code tells the table",
      data?.[0]?.label === table1.label &&
        data[0].kind === "table" &&
        data[0].ordering_open === true,
      show(data),
    );
    const { data: none } = await anon.rpc("menu_place", {
      p_token: "0".repeat(32),
    });
    check("an unknown code finds nothing", none?.length === 0, show(none));
  }

  // ------------------------------------------------------------- an order
  const requestId = randomUUID();
  const lines = [
    { item_id: pork.id, quantity: 2, options: ["less_spicy"], price: 1 },
    { item_id: coffee.id, quantity: 1, note: "ít đá", options: ["no_ice"] },
  ];
  const first = await order(table1.token, lines, {
    requestId,
    language: "ko",
    currency: "KRW",
    name: "Min-jun",
    note: "생일 축하해요",
  });
  check("a guest sends an order", Boolean(first.data), first.error?.message);
  check(
    "the total comes from the menu, not the phone",
    first.data?.total === 2 * 150000 + 20000,
    show(first.data),
  );
  {
    const { data: saved } = await reception
      .from("menu_orders")
      .select("*")
      .eq("id", first.data.id)
      .single();
    check(
      "the kitchen reads the order with place, name, language and lines",
      saved?.place_label === table1.label &&
        saved.place_kind === "table" &&
        saved.guest_name === "Min-jun" &&
        saved.language === "ko" &&
        saved.currency === "KRW" &&
        saved.note === "생일 축하해요" &&
        saved.status === "new",
      show(saved),
    );
    check(
      "lines carry the Vietnamese name for the cooks and the guest's own",
      saved?.lines?.[0]?.name_vi === "Ba rọi kho" &&
        saved.lines[0].name === pork.name.ko &&
        saved.lines[0].price === 150000 &&
        show(saved.lines[0].options) === '["less_spicy"]' &&
        saved.lines[1].note === "ít đá",
      show(saved?.lines),
    );
  }
  {
    const again = await order(table1.token, lines, { requestId });
    check(
      "the same order sent again is recorded once",
      again.data?.id === first.data.id &&
        again.data.number === first.data.number,
      show(again),
    );
    // Ten phones of the same guest fire the same order at once.
    const sameRequest = randomUUID();
    const burst = await Promise.all(
      Array.from({ length: 10 }, () =>
        order(table1.token, [{ item_id: coffee.id, quantity: 1 }], {
          requestId: sameRequest,
        }),
      ),
    );
    const { count } = await admin
      .from("menu_orders")
      .select("id", { count: "exact", head: true })
      .eq("request_id", sameRequest);
    const ids = new Set(burst.filter((b) => b.data).map((b) => b.data.id));
    check(
      "ten copies sent at the same moment make one order",
      count === 1 && ids.size === 1,
      `${count} rows, ${ids.size} ids, errors: ${burst
        .filter((b) => b.error)
        .map((b) => b.error.message)
        .join("; ")}`,
    );
    check(
      "and every copy gets the order back, none an error",
      burst.every((b) => b.data),
      burst
        .filter((b) => b.error)
        .map((b) => b.error.message)
        .join("; "),
    );
  }

  // ------------------------------------------------------------- refused orders
  const refused = [
    ["no lines", []],
    ["quantity 0", [{ item_id: pork.id, quantity: 0 }]],
    ["quantity 21", [{ item_id: pork.id, quantity: 21 }]],
    ["quantity as text", [{ item_id: pork.id, quantity: "two" }]],
    ["quantity 1.5", [{ item_id: pork.id, quantity: 1.5 }]],
    ["negative quantity", [{ item_id: pork.id, quantity: -1 }]],
    ["an unknown option", [{ item_id: pork.id, quantity: 1, options: ["x"] }]],
    ["options not a list", [{ item_id: pork.id, quantity: 1, options: "x" }]],
    ["a bad dish id", [{ item_id: "abc", quantity: 1 }]],
    [
      "a note of 201 characters",
      [{ item_id: pork.id, quantity: 1, note: "a".repeat(201) }],
    ],
    [
      "31 lines",
      Array.from({ length: 31 }, () => ({ item_id: pork.id, quantity: 1 })),
    ],
    ["lines not a list", { item_id: pork.id, quantity: 1 }],
  ];
  for (const [name, bad] of refused) {
    const result = await order(table1.token, bad);
    check(
      `refused: ${name}`,
      !result.data && result.hint === "lines_invalid",
      show(result.error),
    );
  }
  {
    const result = await order(table1.token, [
      { item_id: randomUUID(), quantity: 1 },
    ]);
    check(
      "refused: a dish not on the menu",
      result.hint === "item_unavailable",
      show(result.error),
    );
    const unknown = await order("f".repeat(32), [
      { item_id: pork.id, quantity: 1 },
    ]);
    check(
      "refused: an unknown QR code",
      unknown.hint === "place_unknown",
      show(unknown.error),
    );
    const injection = await order("' or 1=1 --", [
      { item_id: pork.id, quantity: 1 },
    ]);
    check(
      "refused: SQL in the code",
      injection.hint === "place_unknown",
      show(injection.error),
    );
  }
  {
    const long = await order(
      table1.token,
      [{ item_id: pork.id, quantity: 1 }],
      {
        note: "n".repeat(500),
        name: "x".repeat(100),
        language: "xx-YY",
        currency: "dollars",
      },
    );
    const { data: saved } = await admin
      .from("menu_orders")
      .select("note, guest_name, language, currency")
      .eq("id", long.data?.id)
      .single();
    check(
      "a long note and name are cut, a strange language or currency ignored",
      saved?.note.length === 300 &&
        saved.guest_name.length === 40 &&
        saved.language === "en" &&
        saved.currency === null,
      show(saved),
    );
  }

  // ------------------------------------------------------------- sold out, paused
  {
    const { error } = await housekeeping.rpc("set_menu_item_available", {
      p_id: hotpot.id,
      p_available: false,
    });
    check("housekeeping cannot mark a dish sold out", Boolean(error));
    soldOut.add(hotpot.id);
    const { error: soldError } = await reception.rpc(
      "set_menu_item_available",
      { p_id: hotpot.id, p_available: false },
    );
    check("reception marks a dish sold out", !soldError, soldError?.message);
    const result = await order(table1.token, [
      { item_id: pork.id, quantity: 1 },
      { item_id: hotpot.id, quantity: 1 },
    ]);
    check(
      "an order with a sold-out dish is refused",
      result.hint === "item_unavailable",
      show(result.error),
    );
    const { data: shown } = await anon
      .from("menu_items")
      .select("is_available")
      .eq("id", hotpot.id)
      .single();
    check("guests see it sold out", shown?.is_available === false);
    await reception.rpc("set_menu_item_available", {
      p_id: hotpot.id,
      p_available: true,
    });
    soldOut.delete(hotpot.id);
    const back = await order(table1.token, [
      { item_id: hotpot.id, quantity: 1 },
    ]);
    check("back on the menu it can be ordered", Boolean(back.data));
  }
  {
    const { error } = await director.rpc("set_menu_ordering_open", {
      p_open: false,
    });
    check("a director cannot pause ordering", Boolean(error));
    const { error: pauseError } = await reception.rpc(
      "set_menu_ordering_open",
      { p_open: false },
    );
    check("reception pauses ordering", !pauseError, pauseError?.message);
    const result = await order(table1.token, [
      { item_id: pork.id, quantity: 1 },
    ]);
    const { data: place } = await anon.rpc("menu_place", {
      p_token: table1.token,
    });
    check(
      "a paused kitchen refuses orders and the menu says so",
      result.hint === "ordering_closed" && place?.[0]?.ordering_open === false,
      show(result.error),
    );
    await reception.rpc("set_menu_ordering_open", { p_open: true });
    const open = await order(table1.token, [{ item_id: pork.id, quantity: 1 }]);
    check("open again it takes orders", Boolean(open.data));
  }
  {
    await manager
      .from("menu_places")
      .update({ is_active: false })
      .eq("id", room1.id);
    const result = await order(room1.token, [
      { item_id: pork.id, quantity: 1 },
    ]);
    check(
      "a code turned off takes no orders",
      result.hint === "place_unknown",
      show(result.error),
    );
    await manager
      .from("menu_places")
      .update({ is_active: true })
      .eq("id", room1.id);
  }

  // ------------------------------------------------------------- the guest's status
  {
    const roomOrder = await order(
      room1.token,
      [{ item_id: coffee.id, quantity: 1 }],
      { language: "lo" },
    );
    check("a room orders too", Boolean(roomOrder.data));
    const { data: own } = await anon.rpc("menu_order_status", {
      p_token: table1.token,
      p_ids: [first.data.id, roomOrder.data.id],
    });
    check(
      "a guest sees only the orders of their own code",
      own?.length === 1 && own[0].id === first.data.id,
      show(own),
    );
    const { data: saved } = await admin
      .from("menu_orders")
      .select("lines")
      .eq("id", roomOrder.data.id)
      .single();
    check(
      "a Lao guest's order names the dish in Lao",
      saved?.lines?.[0]?.name === coffee.name.lo,
      show(saved?.lines),
    );
  }

  // ------------------------------------------------------------- the kitchen
  {
    const { data: seen } = await housekeeping
      .from("menu_orders")
      .select("id")
      .eq("id", first.data.id);
    check(
      "housekeeping staff may look at orders (staff read)",
      Array.isArray(seen),
    );
    const { error: hkError } = await housekeeping.rpc("set_menu_order_status", {
      p_id: first.data.id,
      p_status: "done",
    });
    check("housekeeping cannot change an order", Boolean(hkError));
    const { error: hkClaim } = await housekeeping.rpc("claim_menu_order", {
      p_id: first.data.id,
    });
    check("housekeeping cannot claim an order", Boolean(hkClaim));
    const { error: direct } = await reception
      .from("menu_orders")
      .update({ status: "done" })
      .eq("id", first.data.id);
    const { data: still } = await admin
      .from("menu_orders")
      .select("status")
      .eq("id", first.data.id)
      .single();
    check(
      "an order changes only through the kitchen's functions",
      Boolean(direct) || still.status === "new",
    );

    // Two printers see the order at the same moment.
    const claims = await Promise.all([
      reception.rpc("claim_menu_order", { p_id: first.data.id }),
      reception2.rpc("claim_menu_order", { p_id: first.data.id }),
    ]);
    check(
      "two printers: only one prints the order",
      claims.filter((c) => c.data === true).length === 1 &&
        claims.every((c) => !c.error),
      show(claims.map((c) => c.data ?? c.error?.message)),
    );
    const { data: printed } = await admin
      .from("menu_orders")
      .select("status, printed_at")
      .eq("id", first.data.id)
      .single();
    check(
      "the claimed order is being prepared",
      printed?.status === "printed" && Boolean(printed.printed_at),
      show(printed),
    );
    const { data: status } = await anon.rpc("menu_order_status", {
      p_token: table1.token,
      p_ids: [first.data.id],
    });
    check(
      "the guest sees it being prepared",
      status?.[0]?.status === "printed",
    );

    const { error: noReason } = await reception.rpc("set_menu_order_status", {
      p_id: first.data.id,
      p_status: "cancelled",
      p_reason: "  ",
    });
    check("cancelling needs a reason", noReason?.hint === "reason_missing");
    const { data: cancelled, error: cancelError } = await reception.rpc(
      "set_menu_order_status",
      { p_id: first.data.id, p_status: "cancelled", p_reason: "Hết thịt" },
    );
    check(
      "reception cancels with a reason",
      !cancelError && cancelled?.cancel_reason === "Hết thịt",
      cancelError?.message,
    );
    const { data: done } = await manager.rpc("set_menu_order_status", {
      p_id: first.data.id,
      p_status: "done",
    });
    check(
      "a manager marks it served; the reason goes",
      done?.status === "done" && done.cancel_reason === null && done.done_at,
      show(done),
    );
    const { error: missingOrder } = await reception.rpc(
      "set_menu_order_status",
      { p_id: randomUUID(), p_status: "done" },
    );
    check("an unknown order is reported", Boolean(missingOrder));
  }

  // ------------------------------------------------------------- Realtime
  {
    const heard = [];
    const refused = [];
    let hear = () => {};
    // As the kitchen screen does: the user's token before the channel joins.
    const { data: auth } = await reception.auth.getSession();
    await reception.realtime.setAuth(auth.session.access_token);
    const channel = reception
      .channel(`e2e-${run}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "menu_orders" },
        (payload) => {
          if (payload.errors?.length) refused.push(...payload.errors);
          else heard.push(payload.new);
          hear();
        },
      );
    const state = await new Promise((resolve) => {
      const timer = setTimeout(() => resolve("TIMED_OUT"), 20_000);
      channel.subscribe((status) => {
        if (status !== "SUBSCRIBED" && status !== "CHANNEL_ERROR") return;
        clearTimeout(timer);
        resolve(status);
      });
    });
    check(
      "the kitchen screen connects to Realtime",
      state === "SUBSCRIBED",
      state,
    );
    const started = Date.now();
    const sent = await order(table1.token, [
      { item_id: coffee.id, quantity: 3 },
    ]);
    const mine = () => heard.find((row) => row.id === sent.data?.id);
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 20_000);
      hear = () => {
        if (mine()) {
          clearTimeout(timer);
          resolve();
        }
      };
      hear();
    });
    check(
      "the kitchen screen hears a new order through Realtime",
      mine()?.total === 60000,
      `${heard.length} events, refused ${show(refused)}, sent ${show(sent.data ?? sent.error)}`,
    );
    if (mine()) console.log(`      (arrived in ${Date.now() - started} ms)`);
    await reception.removeAllChannels();
  }

  // ------------------------------------------------------------- pictures
  {
    // A 1×1 WebP.
    const webp = Uint8Array.from(
      Buffer.from(
        "UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=",
        "base64",
      ),
    );
    picture = `${randomUUID()}/${Date.now()}-400.webp`;
    const { error: denied } = await reception.storage
      .from("menu-images")
      .upload(picture, webp, { contentType: "image/webp" });
    check("reception cannot upload a dish picture", Boolean(denied));
    const { error } = await manager.storage
      .from("menu-images")
      .upload(picture, webp, {
        contentType: "image/webp",
        cacheControl: "31536000",
      });
    check("a manager uploads a dish picture", !error, error?.message);
    const publicUrl = manager.storage.from("menu-images").getPublicUrl(picture)
      .data.publicUrl;
    const response = await fetch(publicUrl);
    check(
      "anybody can load the picture",
      response.ok &&
        response.headers.get("content-type")?.includes("image/webp"),
      `${response.status}`,
    );
    const { error: badType } = await manager.storage
      .from("menu-images")
      .upload(`${randomUUID()}/x.png`, webp, { contentType: "image/png" });
    check("only WebP or JPEG pictures", Boolean(badType));
    const { data: removed, error: removeError } = await manager.storage
      .from("menu-images")
      .remove([picture]);
    check(
      "a manager deletes a picture",
      !removeError && removed?.length === 1,
      removeError?.message ?? show(removed),
    );
    if (!removeError && removed?.length === 1) picture = null;
  }

  // ------------------------------------------------------------- 150 at once
  {
    const tables = await addPlaces(
      manager,
      "table",
      Array.from({ length: 10 }, (_, i) => `L${i + 1}`),
    );
    const menu = items.filter((i) => i.is_available);
    const guests = Array.from({ length: 150 }, (_, n) => ({
      token: tables[n % 10].token,
      lines: Array.from({ length: 1 + (n % 4) }, (_, k) => ({
        item_id: menu[(n * 7 + k * 13) % menu.length].id,
        quantity: 1 + ((n + k) % 3),
      })),
      language: LANGUAGES[n % LANGUAGES.length],
      name: `Guest ${n + 1}`,
    }));
    const started = Date.now();
    const results = await Promise.all(
      guests.map((g) =>
        order(g.token, g.lines, { language: g.language, name: g.name }),
      ),
    );
    const seconds = (Date.now() - started) / 1000;
    const ok = results.filter((r) => r.data);
    check(
      "150 guests at 10 tables order at the same time",
      ok.length === 150,
      `${ok.length} sent; ${results
        .filter((r) => r.error)
        .slice(0, 3)
        .map((r) => r.error.message)
        .join("; ")}`,
    );
    console.log(`      (150 orders in ${seconds.toFixed(1)} s)`);
    const numbers = ok.map((r) => r.data.number);
    check(
      "every order has its own number",
      new Set(numbers).size === numbers.length,
    );
    const expected = guests.reduce(
      (sum, g) =>
        sum +
        g.lines.reduce(
          (s, l) =>
            s + items.find((i) => i.id === l.item_id).price * l.quantity,
          0,
        ),
      0,
    );
    check(
      "and the right total",
      ok.reduce((sum, r) => sum + r.data.total, 0) === expected,
    );
    const { data: kitchen, error } = await reception
      .from("menu_orders")
      .select("id")
      .in(
        "place_id",
        tables.map((t) => t.id),
      );
    check(
      "the kitchen sees all 150",
      !error && kitchen?.length === 150,
      `${kitchen?.length}`,
    );

    // One code used by someone playing with it: 60 in 10 minutes, then no more.
    const [flood] = await addPlaces(manager, "table", ["flood"]);
    const floodResults = await Promise.all(
      Array.from({ length: 60 }, () =>
        order(flood.token, [{ item_id: coffee.id, quantity: 1 }]),
      ),
    );
    const extra = await order(flood.token, [
      { item_id: coffee.id, quantity: 1 },
    ]);
    check(
      "one code takes 60 orders in 10 minutes, then stops",
      floodResults.every((r) => r.data) && extra.hint === "too_many",
      `${floodResults.filter((r) => r.data).length} sent, then ${extra.hint}`,
    );
  }
}

async function cleanUp() {
  console.log("\nDọn dữ liệu test...");
  for (const id of soldOut) {
    await admin.from("menu_items").update({ is_available: true }).eq("id", id);
  }
  await admin.from("menu_settings").update({ ordering_open: true }).eq("id", 1);
  if (picture) await admin.storage.from("menu-images").remove([picture]);
  const { data: places } = await admin
    .from("menu_places")
    .select("id")
    .like("label", `${PREFIX}-%`);
  const ids = [...new Set([...placeIds, ...(places ?? []).map((p) => p.id)])];
  if (ids.length > 0) {
    await admin.from("menu_orders").delete().in("place_id", ids);
    await admin.from("menu_places").delete().in("id", ids);
    await admin
      .from("audit_log")
      .delete()
      .eq("table_name", "menu_places")
      .in("row_id", ids);
  }
  for (const id of users) {
    await admin.from("audit_log").delete().eq("actor", id);
    await admin.auth.admin.deleteUser(id);
  }

  const { count: orders } = await admin
    .from("menu_orders")
    .select("id", { count: "exact", head: true })
    .in("place_id", ids.length ? ids : [randomUUID()]);
  const { count: left } = await admin
    .from("menu_places")
    .select("id", { count: "exact", head: true })
    .like("label", "E2E-%");
  const { data: settings } = await admin
    .from("menu_settings")
    .select("ordering_open")
    .eq("id", 1)
    .single();
  const { count: unavailable } = await admin
    .from("menu_items")
    .select("id", { count: "exact", head: true })
    .eq("is_available", false);
  check(
    "nothing of the test is left; ordering open, every dish available",
    orders === 0 &&
      left === 0 &&
      settings?.ordering_open === true &&
      unavailable === 0,
    show({ orders, left, settings, unavailable }),
  );
}

try {
  await main();
} catch (error) {
  check("the test ran to the end", false, error?.stack ?? String(error));
} finally {
  await cleanUp();
  console.log(`\n${checks - failures}/${checks} kiểm tra đạt.`);
  process.exit(failures === 0 ? 0 : 1);
}
