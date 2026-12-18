import { CardLink } from "@/components/dashboard/card-link";
import { StatusBadge, toneDotClass } from "@/components/manager/status-badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { BOOKING_STATUS, ROOM_STATUS, type RoomStatus } from "@/lib/domain";
import { formatNumber, formatPercent, formatVND } from "@/lib/format";
import { SAMPLE_TODAY, bookings, rooms, stockByItem } from "@/lib/sample-data";

/** Rooms, arrivals and stock; sample data until those modules have tables. */

const ROOM_STATUS_ORDER: RoomStatus[] = [
  "occupied",
  "available",
  "cleaning",
  "maintenance",
];

export function RoomStatusCard() {
  const roomCounts = ROOM_STATUS_ORDER.map((status) => ({
    status,
    count: rooms.filter((room) => room.status === status).length,
  }));
  const occupied = roomCounts[0].count;
  const sellable = rooms.filter((room) => room.status !== "maintenance").length;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tình trạng phòng</CardTitle>
        <CardDescription>
          Công suất {formatPercent(occupied / sellable)} ({occupied}/{sellable}{" "}
          phòng đang bán)
        </CardDescription>
        <CardAction>
          <CardLink href="/rooms">Sơ đồ phòng</CardLink>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        <Progress
          value={(occupied / sellable) * 100}
          aria-label="Công suất phòng"
        />
        <ul className="grid grid-cols-2 gap-3">
          {roomCounts.map(({ status, count }) => (
            <li key={status} className="rounded-md border p-3">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span
                  aria-hidden
                  className={`size-2 rounded-full ${toneDotClass(ROOM_STATUS[status].tone)}`}
                />
                {ROOM_STATUS[status].label}
              </p>
              <p className="mt-1 text-xl font-semibold">{count}</p>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

export function ArrivalsCard() {
  const arrivals = bookings.filter(
    (b) =>
      b.check_in === SAMPLE_TODAY &&
      (b.status === "confirmed" || b.status === "pending"),
  );
  const departures = bookings.filter(
    (b) => b.check_out === SAMPLE_TODAY && b.status === "checked_in",
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle>Khách đến và đi hôm nay</CardTitle>
        <CardDescription>
          {arrivals.length} lượt đến, {departures.length} lượt trả phòng
        </CardDescription>
        <CardAction>
          <CardLink href="/bookings">Đặt phòng</CardLink>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <section>
          <h3 className="mb-2 text-xs font-medium text-muted-foreground uppercase">
            Sắp đến
          </h3>
          <ul className="space-y-2">
            {arrivals.map((b) => (
              <li
                key={b.id}
                className="flex items-center justify-between gap-2"
              >
                <span>
                  <span className="font-medium">{b.guest_name}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    · P.{b.rooms.join(", ")}
                  </span>
                </span>
                <StatusBadge {...BOOKING_STATUS[b.status]} />
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h3 className="mb-2 text-xs font-medium text-muted-foreground uppercase">
            Trả phòng
          </h3>
          <ul className="space-y-2">
            {departures.map((b) => (
              <li
                key={b.id}
                className="flex items-center justify-between gap-2"
              >
                <span>
                  <span className="font-medium">{b.guest_name}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    · P.{b.rooms.join(", ")}
                  </span>
                </span>
                <span className="text-muted-foreground tabular-nums">
                  Còn nợ {formatVND(b.total_amount - b.paid_amount)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </CardContent>
    </Card>
  );
}

export function LowStockCard() {
  const lowStock = stockByItem().filter((row) => row.isLow);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Hàng dưới mức tồn tối thiểu</CardTitle>
        <CardDescription>
          {lowStock.length} mặt hàng cần đặt thêm
        </CardDescription>
        <CardAction>
          <CardLink href="/inventory/stock">Tồn kho</CardLink>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ul className="space-y-3 text-sm">
          {lowStock.map(({ item, qty }) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3"
            >
              <span>
                <span className="block font-medium">{item.name}</span>
                <span className="text-xs text-muted-foreground">
                  {item.sku}
                </span>
              </span>
              <span className="text-right tabular-nums">
                {formatNumber(qty)} / {formatNumber(item.min_stock)}{" "}
                {item.base_unit}
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
