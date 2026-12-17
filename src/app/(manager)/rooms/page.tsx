import { Plus } from "lucide-react";
import type { Metadata } from "next";

import { PageHeader } from "@/components/manager/page-header";
import { StatusBadge } from "@/components/manager/status-badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ROOM_STATUS, type RoomStatus } from "@/lib/domain";
import { formatDate } from "@/lib/format";
import { roomTypeOf, rooms, type Room } from "@/lib/sample-data";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Sơ đồ phòng · ResortManagement" };

const FILTERS: Array<{ value: "all" | RoomStatus; label: string }> = [
  { value: "all", label: "Tất cả" },
  { value: "available", label: ROOM_STATUS.available.label },
  { value: "occupied", label: ROOM_STATUS.occupied.label },
  { value: "cleaning", label: ROOM_STATUS.cleaning.label },
  { value: "maintenance", label: ROOM_STATUS.maintenance.label },
];

const STATUS_BORDER: Record<RoomStatus, string> = {
  available: "border-l-status-good",
  occupied: "border-l-status-info",
  cleaning: "border-l-status-warning",
  maintenance: "border-l-status-critical",
};

export default function RoomsPage() {
  return (
    <>
      <PageHeader
        title="Sơ đồ phòng"
        description="Trạng thái từng phòng theo thời gian thực. Phòng phải sạch mới được giao cho khách mới."
      >
        <Button disabled>
          <Plus aria-hidden />
          Thêm phòng
        </Button>
      </PageHeader>

      <Tabs defaultValue="all">
        <TabsList className="flex-wrap">
          {FILTERS.map((filter) => (
            <TabsTrigger key={filter.value} value={filter.value}>
              {filter.label}
              <span className="text-muted-foreground tabular-nums">
                {filter.value === "all"
                  ? rooms.length
                  : rooms.filter((r) => r.status === filter.value).length}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>
        {FILTERS.map((filter) => (
          <TabsContent key={filter.value} value={filter.value} className="mt-4">
            <RoomBoard
              rooms={
                filter.value === "all"
                  ? rooms
                  : rooms.filter((r) => r.status === filter.value)
              }
            />
          </TabsContent>
        ))}
      </Tabs>
    </>
  );
}

function RoomBoard({ rooms }: { rooms: Room[] }) {
  const zones = [...new Set(rooms.map((room) => room.zone))];

  if (rooms.length === 0) {
    return <p className="text-sm text-muted-foreground">Không có phòng nào.</p>;
  }

  return (
    <div className="space-y-6">
      {zones.map((zone) => (
        <section key={zone}>
          <h2 className="mb-3 text-sm font-medium text-muted-foreground">
            {zone}
          </h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
            {rooms
              .filter((room) => room.zone === zone)
              .map((room) => (
                <li
                  key={room.id}
                  className={cn(
                    "space-y-2 rounded-lg border border-l-4 bg-card p-3",
                    STATUS_BORDER[room.status],
                  )}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-lg font-semibold">{room.number}</span>
                    <span className="text-xs text-muted-foreground">
                      {roomTypeOf(room).code}
                    </span>
                  </div>
                  <StatusBadge {...ROOM_STATUS[room.status]} />
                  <p className="min-h-8 text-xs text-muted-foreground">
                    {room.guest_name ? (
                      <>
                        <span className="block truncate text-foreground">
                          {room.guest_name}
                        </span>
                        Trả phòng {formatDate(room.check_out!)}
                      </>
                    ) : (
                      (room.note ?? roomTypeOf(room).name)
                    )}
                  </p>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
