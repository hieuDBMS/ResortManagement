import { Plus } from "lucide-react";
import type { Metadata } from "next";

import { DataTable } from "@/components/manager/data-table";
import { PageHeader } from "@/components/manager/page-header";
import { StatusBadge } from "@/components/manager/status-badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BOOKING_STATUS, type BookingStatus } from "@/lib/domain";
import { formatDate, formatVND, nightsBetween } from "@/lib/format";
import { bookings, type Booking } from "@/lib/sample-data";

export const metadata: Metadata = { title: "Đặt phòng · ResortManagement" };

const FILTERS: Array<{
  value: string;
  label: string;
  statuses?: BookingStatus[];
}> = [
  { value: "all", label: "Tất cả" },
  { value: "upcoming", label: "Sắp đến", statuses: ["pending", "confirmed"] },
  { value: "in_house", label: "Đang ở", statuses: ["checked_in"] },
  { value: "done", label: "Đã trả phòng", statuses: ["checked_out"] },
  {
    value: "cancelled",
    label: "Hủy / không đến",
    statuses: ["cancelled", "no_show"],
  },
];

export default function BookingsPage() {
  return (
    <>
      <PageHeader
        title="Đặt phòng"
        description="Một phòng không bao giờ có hai đặt phòng trùng ngày. Chỉ nhận phòng cho đặt phòng đã xác nhận, từ ngày đến trở đi."
      >
        <Button disabled>
          <Plus aria-hidden />
          Tạo đặt phòng
        </Button>
      </PageHeader>

      <Tabs defaultValue="all">
        <TabsList>
          {FILTERS.map((filter) => (
            <TabsTrigger key={filter.value} value={filter.value}>
              {filter.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {FILTERS.map((filter) => (
          <TabsContent key={filter.value} value={filter.value} className="mt-4">
            <BookingTable
              rows={
                filter.statuses
                  ? bookings.filter((b) => filter.statuses!.includes(b.status))
                  : bookings
              }
            />
          </TabsContent>
        ))}
      </Tabs>
    </>
  );
}

function BookingTable({ rows }: { rows: Booking[] }) {
  return (
    <DataTable<Booking>
      rows={rows}
      rowKey={(row) => row.id}
      empty="Không có đặt phòng nào."
      columns={[
        {
          key: "code",
          phone: "meta",
          header: "Mã",
          cell: (row) => <span className="font-mono text-xs">{row.code}</span>,
        },
        {
          key: "guest",
          phone: "title",
          header: "Khách",
          cell: (row) => <span className="font-medium">{row.guest_name}</span>,
        },
        { key: "rooms", header: "Phòng", cell: (row) => row.rooms.join(", ") },
        {
          key: "dates",
          phone: "meta",
          header: "Lưu trú",
          cell: (row) => (
            <span className="whitespace-nowrap">
              {formatDate(row.check_in)} → {formatDate(row.check_out)}
              <span className="text-muted-foreground">
                {" "}
                · {nightsBetween(row.check_in, row.check_out)} đêm
              </span>
            </span>
          ),
        },
        {
          key: "pax",
          header: "Khách",
          align: "right",
          cell: (row) =>
            `${row.adults}NL${row.children ? ` + ${row.children}TE` : ""}`,
        },
        { key: "channel", header: "Kênh", cell: (row) => row.channel },
        {
          key: "total",
          phone: "value",
          header: "Tổng tiền",
          align: "right",
          cell: (row) => formatVND(row.total_amount),
        },
        {
          key: "due",
          header: "Còn lại",
          align: "right",
          cell: (row) => {
            const due = row.total_amount - row.paid_amount;
            return due > 0 && row.status !== "cancelled" ? (
              formatVND(due)
            ) : (
              <span className="text-muted-foreground">0 ₫</span>
            );
          },
        },
        {
          key: "status",
          phone: "meta",
          header: "Trạng thái",
          cell: (row) => <StatusBadge {...BOOKING_STATUS[row.status]} />,
        },
      ]}
    />
  );
}
