"use client";

import {
  Bluetooth,
  BluetoothOff,
  Check,
  Loader2,
  Pause,
  Play,
  Printer,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";

import { setOrderingOpen, translateNotes } from "@/app/(manager)/menu/actions";
import { NativeSelect } from "@/components/finance/fields";
import { RESORT_NAME } from "@/components/manager/brand";
import { StatusBadge } from "@/components/manager/status-badge";
import { TicketPaper } from "@/components/menu/ticket-paper";
import { Button } from "@/components/ui/button";
import { formatVND } from "@/lib/format";
import { textJob, type PaperWidth } from "@/lib/menu/escpos";
import { LANGUAGES } from "@/lib/menu/languages";
import {
  bluetoothAvailable,
  connectPrinter,
  disconnectPrinter,
  printBytes,
  usePrinter,
} from "@/lib/menu/printer";
import { choiceRows, ticketLines, type TicketLine } from "@/lib/menu/ticket";
import { ticketJob } from "@/lib/menu/ticket-canvas";
import {
  OPTION_LABEL,
  ORDER_STATUS,
  placeName,
  type MenuOrder,
  type OrderStatus,
} from "@/lib/menu/types";
import { useStoredText } from "@/lib/stored";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

/**
 * The kitchen's screen (FR-Q08, FR-Q09): new orders arrive at once through Supabase
 * Realtime, straight from the database, so a busy evening costs the app's server
 * nothing (NFR-12). One device with a Bluetooth printer prints them by itself; more
 * devices may print too, each order once (claim_menu_order).
 */

type Settings = {
  autoPrint: boolean;
  paper: PaperWidth;
  /** "text": fast, without Vietnamese marks, for busy hours (FR-Q13). */
  mode: "image" | "text";
  sound: boolean;
};

const SETTINGS_KEY = "kitchen-settings";
const DEFAULTS: Settings = {
  autoPrint: false,
  paper: 58,
  mode: "image",
  sound: true,
};
const DAY_MS = 24 * 60 * 60 * 1000;
const POLL_MS = 30_000;

type View = "waiting" | "done" | "cancelled";
const VIEWS: { id: View; label: string; statuses: OrderStatus[] }[] = [
  { id: "waiting", label: "Đang chờ", statuses: ["new", "printed"] },
  { id: "done", label: "Đã phục vụ", statuses: ["done"] },
  { id: "cancelled", label: "Đã hủy", statuses: ["cancelled"] },
];

function parseSettings(text: string | null): Settings {
  try {
    return { ...DEFAULTS, ...(JSON.parse(text ?? "{}") as Partial<Settings>) };
  } catch {
    return DEFAULTS;
  }
}

/** A short "ding" made by the browser: no sound file to load. */
function ding(context: AudioContext | null) {
  if (!context) return;
  const now = context.currentTime;
  for (const [i, frequency] of [880, 1320].entries()) {
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0.0001, now + i * 0.18);
    volume.gain.exponentialRampToValueAtTime(0.4, now + i * 0.18 + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.18 + 0.35);
    tone.connect(volume).connect(context.destination);
    tone.start(now + i * 0.18);
    tone.stop(now + i * 0.18 + 0.4);
  }
}

const minutesAgo = (iso: string, now: number) =>
  Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));

export function KitchenView({
  canHandle,
  orderingOpen: initialOpen,
}: {
  canHandle: boolean;
  orderingOpen: boolean;
}) {
  const [orders, setOrders] = useState<MenuOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [view, setView] = useState<View>("waiting");
  const [storedSettings, setStoredSettings] = useStoredText(SETTINGS_KEY);
  const settings = useMemo(
    () => parseSettings(storedSettings),
    [storedSettings],
  );
  const [now, setNow] = useState(() => Date.now());
  const [notice, setNotice] = useState<string>();
  const [busy, setBusy] = useState<string | null>(null);
  const [paper, setPaper] = useState<TicketLine[] | null>(null);
  const [open, setOpen] = useState(initialOpen);
  const [pending, startTransition] = useTransition();
  const printer = usePrinter();
  const audio = useRef<AudioContext | null>(null);
  const seen = useRef<Set<string> | null>(null);
  /** Orders on their way to the printer now. */
  const printing = useRef(new Set<string>());
  const [printingIds, setPrintingIds] = useState<string[]>([]);

  const change = (next: Partial<Settings>) =>
    setStoredSettings(JSON.stringify({ ...settings, ...next }));

  const merge = useCallback((rows: MenuOrder[]) => {
    setOrders((current) => {
      const byId = new Map((current ?? []).map((order) => [order.id, order]));
      for (const row of rows) {
        const old = byId.get(row.id);
        if (!old || old.updated_at <= row.updated_at) byId.set(row.id, row);
      }
      return [...byId.values()]
        .filter((order) => Date.now() - Date.parse(order.created_at) < DAY_MS)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    });
  }, []);

  // ------------------------------------------------------------ Reading, live
  useEffect(() => {
    const supabase = createClient();
    let stopped = false;
    let subscribed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function load() {
      const { data, error: failed } = await supabase
        .from("menu_orders")
        .select("*")
        .gte("created_at", new Date(Date.now() - DAY_MS).toISOString())
        .order("created_at", { ascending: false })
        .limit(500);
      if (stopped) return;
      if (failed) {
        setError(`Chưa đọc được đơn: ${failed.message}`);
        return;
      }
      setError(null);
      merge(data as unknown as MenuOrder[]);
    }
    // Without the live channel, ask every 30 seconds; with it, every 2 minutes all
    // the same, since a channel can go quiet without saying so.
    let ticks = 0;
    function plan() {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        ticks += 1;
        if (!document.hidden && (!subscribed || ticks % 4 === 0)) await load();
        plan();
      }, POLL_MS);
    }
    // Realtime checks the reader's rights with the token it was given when the channel
    // joined. Joined before the session is read, it reads as a stranger: every order
    // then comes as "401 Unauthorized" and the screen hears nothing. So the token
    // first, and again whenever it is renewed.
    const { data: auth } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (session) void supabase.realtime.setAuth(session.access_token);
      },
    );
    let channel: ReturnType<typeof supabase.channel> | null = null;
    async function listen() {
      const { data } = await supabase.auth.getSession();
      if (stopped) return;
      if (data.session) {
        await supabase.realtime.setAuth(data.session.access_token);
      }
      if (stopped) return;
      channel = supabase
        .channel("kitchen-orders")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "menu_orders" },
          (payload) => {
            // Refused by Realtime: fall back to asking every 30 seconds.
            if (payload.errors?.length) {
              subscribed = false;
              setLive(false);
              void load();
              return;
            }
            if (payload.new && "id" in payload.new) {
              merge([payload.new as unknown as MenuOrder]);
            }
          },
        )
        .subscribe((status) => {
          subscribed = status === "SUBSCRIBED";
          setLive(subscribed);
          // Anything that came while the channel was down.
          if (subscribed) void load();
        });
    }
    const onVisible = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    void load();
    void listen();
    plan();
    const clock = setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(clock);
      document.removeEventListener("visibilitychange", onVisible);
      auth.subscription.unsubscribe();
      if (channel) void supabase.removeChannel(channel);
    };
  }, [merge]);

  // The screen stays on while the kitchen works.
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const request = () => {
      if (document.hidden || !("wakeLock" in navigator)) return;
      navigator.wakeLock
        .request("screen")
        .then((sentinel) => (lock = sentinel))
        .catch(() => {});
    };
    request();
    document.addEventListener("visibilitychange", request);
    return () => {
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, []);

  // ------------------------------------------------------------ Status
  async function setStatus(
    order: MenuOrder,
    status: OrderStatus,
    reason?: string,
  ) {
    setBusy(order.id);
    const { data, error: failed } = await createClient().rpc(
      "set_menu_order_status",
      { p_id: order.id, p_status: status, p_reason: reason },
    );
    setBusy(null);
    if (failed) {
      setNotice(failed.message);
      return;
    }
    merge([data as unknown as MenuOrder]);
  }

  // ------------------------------------------------------------ Printing
  async function linesOf(order: MenuOrder, copy: boolean) {
    const notes = [order.note, ...order.lines.map((line) => line.note)].filter(
      (note): note is string => Boolean(note),
    );
    const translations =
      notes.length > 0 && order.language !== "vi"
        ? await translateNotes(notes).catch(() => ({}))
        : {};
    return ticketLines(order, { resort: RESORT_NAME, translations, copy });
  }

  /** Prints on the Bluetooth printer. `claim`: a new order, which only one device prints. */
  async function printOrder(order: MenuOrder, claim: boolean) {
    if (printing.current.has(order.id)) return;
    printing.current.add(order.id);
    setPrintingIds([...printing.current]);
    try {
      if (claim) {
        const { data: mine, error: failed } = await createClient().rpc(
          "claim_menu_order",
          { p_id: order.id },
        );
        if (failed || !mine) return; // Another device has it.
      }
      const lines = await linesOf(order, !claim);
      await printBytes(
        settings.mode === "text"
          ? textJob(lines, settings.paper)
          : ticketJob(lines, settings.paper),
      );
      if (!claim && order.status === "new") await setStatus(order, "printed");
    } catch {
      // The order goes back to "Mới", so that it is printed again.
      if (claim) await setStatus(order, "new");
      setNotice(
        `Chưa in được đơn #${order.number}. Kiểm tra máy in rồi bấm “In”.`,
      );
      change({ autoPrint: false });
    } finally {
      printing.current.delete(order.id);
      setPrintingIds([...printing.current]);
    }
  }

  async function printInBrowser(order: MenuOrder) {
    setPaper(await linesOf(order, order.status !== "new"));
    if (order.status === "new" && canHandle) void setStatus(order, "printed");
  }
  useEffect(() => {
    if (!paper) return;
    const after = () => setPaper(null);
    window.addEventListener("afterprint", after, { once: true });
    window.print();
    return () => window.removeEventListener("afterprint", after);
  }, [paper]);

  // New orders: a sound, and the printer when it prints by itself.
  useEffect(() => {
    if (!orders) return;
    const fresh = orders.filter((order) => order.status === "new");
    if (seen.current === null) {
      seen.current = new Set(orders.map((order) => order.id));
    } else {
      const arrived = fresh.filter((order) => !seen.current!.has(order.id));
      arrived.forEach((order) => seen.current!.add(order.id));
      if (arrived.length > 0 && settings.sound) ding(audio.current);
    }
    if (canHandle && settings.autoPrint && printer.status === "ready") {
      // Oldest first: the kitchen cooks in order. The printer is the outside
      // system this effect drives; its state changes come after the printing.
      for (const order of [...fresh].reverse()) {
        void printOrder(order, true);
      }
    }
    // printOrder reads the latest settings through the render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders, settings.autoPrint, settings.sound, printer.status, canHandle]);

  function startSound() {
    // Browsers allow sound only after a tap.
    audio.current ??= new AudioContext();
    void audio.current.resume();
  }

  // ------------------------------------------------------------ Screen
  const counts = Object.fromEntries(
    VIEWS.map((v) => [
      v.id,
      (orders ?? []).filter((order) => v.statuses.includes(order.status))
        .length,
    ]),
  ) as Record<View, number>;
  const shown = (orders ?? [])
    .filter((order) =>
      VIEWS.find((v) => v.id === view)!.statuses.includes(order.status),
    )
    // Waiting: oldest first, as they are cooked.
    .sort((a, b) =>
      view === "waiting"
        ? a.created_at.localeCompare(b.created_at)
        : b.created_at.localeCompare(a.created_at),
    );

  return (
    <div className="space-y-4">
      <div className="print:hidden">
        <section
          aria-label="Máy in và nhận đơn"
          className="flex flex-col gap-3 rounded-xl border bg-card p-3 sm:flex-row sm:flex-wrap sm:items-center"
        >
          <span className="flex items-center gap-2 text-sm">
            <span
              aria-hidden
              className={cn(
                "size-2 rounded-full",
                live ? "bg-status-good" : "bg-status-warning",
              )}
            />
            {live
              ? "Đang nhận đơn trực tiếp"
              : "Đang kết nối lại (30 giây hỏi một lần)"}
          </span>
          {canHandle ? (
            <>
              <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
                {printer.status === "none" ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      startSound();
                      void connectPrinter();
                    }}
                    disabled={!bluetoothAvailable()}
                    title={
                      bluetoothAvailable()
                        ? undefined
                        : "Trình duyệt này không có Bluetooth: dùng Chrome trên Android hoặc máy tính"
                    }
                  >
                    <Bluetooth aria-hidden />
                    Kết nối máy in
                  </Button>
                ) : (
                  <Button variant="outline" onClick={disconnectPrinter}>
                    {printer.status === "connecting" ||
                    printer.status === "printing" ? (
                      <Loader2 className="animate-spin" aria-hidden />
                    ) : printer.status === "lost" ? (
                      <BluetoothOff aria-hidden />
                    ) : (
                      <Bluetooth aria-hidden />
                    )}
                    {printer.name}
                    <span className="text-muted-foreground">
                      {printer.status === "lost"
                        ? "· mất kết nối"
                        : printer.status === "printing"
                          ? "· đang in"
                          : "· ngắt"}
                    </span>
                  </Button>
                )}
                <label className="flex min-h-9 items-center gap-2 rounded-md border px-3 text-sm pointer-coarse:min-h-11">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={settings.autoPrint}
                    onChange={(event) => {
                      startSound();
                      change({ autoPrint: event.target.checked });
                    }}
                  />
                  Tự in đơn mới
                </label>
                <NativeSelect
                  aria-label="Khổ giấy"
                  className="w-auto"
                  value={String(settings.paper)}
                  onChange={(event) =>
                    change({ paper: Number(event.target.value) as PaperWidth })
                  }
                  options={[
                    { value: "58", label: "Giấy 58 mm" },
                    { value: "80", label: "Giấy 80 mm" },
                  ]}
                />
                <NativeSelect
                  aria-label="Kiểu in"
                  className="w-auto"
                  value={settings.mode}
                  onChange={(event) =>
                    change({ mode: event.target.value as Settings["mode"] })
                  }
                  options={[
                    { value: "image", label: "In có dấu (3-5 giây)" },
                    { value: "text", label: "In nhanh, không dấu" },
                  ]}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={settings.sound ? "Tắt âm báo" : "Bật âm báo"}
                  aria-pressed={settings.sound}
                  onClick={() => {
                    startSound();
                    change({ sound: !settings.sound });
                  }}
                >
                  {settings.sound ? (
                    <Volume2 aria-hidden />
                  ) : (
                    <VolumeX aria-hidden />
                  )}
                </Button>
              </div>
              <Button
                variant={open ? "outline" : "default"}
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    try {
                      const result = await setOrderingOpen(!open);
                      if (result.ok) setOpen(!open);
                      setNotice(result.message);
                    } catch {
                      setNotice("Mất kết nối. Thử lại.");
                    }
                  })
                }
              >
                {open ? <Pause aria-hidden /> : <Play aria-hidden />}
                {open ? "Tạm ngưng nhận đơn" : "Mở nhận đơn"}
              </Button>
            </>
          ) : null}
        </section>
        {printer.error ? (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {printer.error}
          </p>
        ) : null}
        {!open ? (
          <p
            role="status"
            className="mt-2 rounded-lg border border-status-warning/40 bg-status-warning/10 p-3 text-sm"
          >
            Đang tạm ngưng: khách xem được thực đơn nhưng không gửi được đơn.
          </p>
        ) : null}
        <p role="status" className="mt-2 min-h-5 text-sm text-muted-foreground">
          {notice}
        </p>

        <div
          role="tablist"
          aria-label="Lọc đơn"
          className="flex gap-2 overflow-x-auto"
        >
          {VIEWS.map((v) => (
            <button
              key={v.id}
              role="tab"
              type="button"
              aria-selected={view === v.id}
              onClick={() => setView(v.id)}
              className={cn(
                "flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium",
                view === v.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "hover:bg-accent",
              )}
            >
              {v.label}
              <span className="tabular-nums opacity-80">{counts[v.id]}</span>
            </button>
          ))}
        </div>

        {error ? (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {error}
          </p>
        ) : null}
        {orders === null && !error ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-56 animate-skeleton rounded-xl bg-muted"
              />
            ))}
          </div>
        ) : null}
        {orders !== null && shown.length === 0 ? (
          <p className="mt-6 rounded-xl border p-6 text-center text-sm text-muted-foreground">
            {view === "waiting"
              ? "Chưa có đơn nào đang chờ. Đơn mới hiện ở đây ngay khi khách gửi."
              : "Không có đơn nào trong 24 giờ qua."}
          </p>
        ) : null}

        <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              now={now}
              busy={busy === order.id || printingIds.includes(order.id)}
              canHandle={canHandle}
              printerReady={
                printer.status === "ready" || printer.status === "lost"
              }
              onStatus={(status, reason) =>
                void setStatus(order, status, reason)
              }
              onPrint={() => void printOrder(order, false)}
              onBrowserPrint={() => void printInBrowser(order)}
            />
          ))}
        </ul>
      </div>

      {paper ? (
        <div className="hidden [page:ticket] print:block">
          <TicketPaper lines={paper} />
        </div>
      ) : null}
    </div>
  );
}

function OrderCard({
  order,
  now,
  busy,
  canHandle,
  printerReady,
  onStatus,
  onPrint,
  onBrowserPrint,
}: {
  order: MenuOrder;
  now: number;
  busy: boolean;
  canHandle: boolean;
  printerReady: boolean;
  onStatus: (status: OrderStatus, reason?: string) => void;
  onPrint: () => void;
  onBrowserPrint: () => void;
}) {
  const waited = minutesAgo(order.created_at, now);
  const late =
    order.status !== "done" && order.status !== "cancelled" && waited >= 20;
  const language = LANGUAGES.find(({ code }) => code === order.language);
  return (
    <li
      className={cn(
        "flex flex-col rounded-xl border bg-card shadow-sm",
        order.status === "new" &&
          "border-status-warning ring-1 ring-status-warning/40",
      )}
    >
      <div className="flex items-start justify-between gap-3 border-b p-3">
        <div className="min-w-0">
          <p className="font-display text-2xl leading-tight font-bold">
            {placeName(order.place_kind, order.place_label)}
          </p>
          <p className="text-sm text-muted-foreground">
            #{order.number}
            {order.guest_name ? ` · ${order.guest_name}` : ""}
            {order.language !== "vi" && language ? ` · ${language.vi}` : ""}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <StatusBadge {...ORDER_STATUS[order.status]} />
          <span
            className={cn(
              "text-xs tabular-nums",
              late ? "font-semibold text-destructive" : "text-muted-foreground",
            )}
          >
            {waited === 0 ? "vừa gửi" : `${waited} phút trước`}
          </span>
        </div>
      </div>
      <ul className="flex-1 space-y-2 p-3">
        {order.lines.map((line, i) => (
          <li key={i}>
            <p className="flex items-baseline justify-between gap-3 font-medium">
              <span className="min-w-0">
                <span className="mr-1 tabular-nums">{line.quantity} ×</span>
                {line.name_vi}
              </span>
              <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                {formatVND(line.price * line.quantity)}
              </span>
            </p>
            {choiceRows(line.choices ?? []).map(([group, names]) => (
              <p
                key={group + names}
                className="text-sm font-semibold text-status-serious"
              >
                {group ? (
                  <span className="font-normal text-muted-foreground">
                    {group}:{" "}
                  </span>
                ) : null}
                {names}
              </p>
            ))}
            {line.options.length > 0 ? (
              <p className="text-sm font-medium text-status-serious">
                {line.options.map((option) => OPTION_LABEL[option]).join(", ")}
              </p>
            ) : null}
            {line.note ? (
              <p className="text-sm break-words text-muted-foreground italic">
                “{line.note}”
              </p>
            ) : null}
          </li>
        ))}
        {order.note ? (
          <li className="rounded-md bg-muted p-2 text-sm break-words">
            Ghi chú: {order.note}
          </li>
        ) : null}
        {order.cancel_reason ? (
          <li className="text-sm text-muted-foreground">
            Lý do hủy: {order.cancel_reason}
          </li>
        ) : null}
      </ul>
      <div className="flex flex-wrap items-center gap-2 border-t p-3">
        <span className="mr-auto flex items-baseline gap-1.5 tabular-nums">
          <span className="text-xs text-muted-foreground">Tổng</span>
          <span className="font-semibold">{formatVND(order.total)}</span>
        </span>
        {canHandle ? (
          <>
            {busy ? (
              <Loader2
                className="size-4 animate-spin"
                aria-label="Đang xử lý"
              />
            ) : null}
            {order.status === "new" || order.status === "printed" ? (
              <>
                {printerReady ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={onPrint}
                  >
                    <Printer aria-hidden />
                    {order.status === "new" ? "In" : "In lại"}
                  </Button>
                ) : null}
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={onBrowserPrint}
                >
                  <Printer aria-hidden />
                  In trình duyệt
                </Button>
                {order.status === "new" ? (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => onStatus("printed")}
                  >
                    Nhận làm
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => onStatus("done")}
                  >
                    <Check aria-hidden />
                    Đã phục vụ
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Hủy đơn #${order.number}`}
                  disabled={busy}
                  onClick={() => {
                    const reason = prompt(`Lý do hủy đơn #${order.number}?`);
                    if (reason?.trim()) onStatus("cancelled", reason.trim());
                  }}
                >
                  <X aria-hidden />
                </Button>
              </>
            ) : (
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() =>
                  onStatus(order.status === "done" ? "printed" : "new")
                }
              >
                <RotateCcw aria-hidden />
                {order.status === "done" ? "Chưa xong" : "Khôi phục"}
              </Button>
            )}
          </>
        ) : null}
      </div>
    </li>
  );
}
