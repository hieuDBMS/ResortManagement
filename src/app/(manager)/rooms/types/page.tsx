import { Plus } from "lucide-react";
import type { Metadata } from "next";

import { DataTable } from "@/components/manager/data-table";
import { PageHeader } from "@/components/manager/page-header";
import { StatusBadge } from "@/components/manager/status-badge";
import { Button } from "@/components/ui/button";
import { formatVND } from "@/lib/format";
import { roomTypes, rooms, type RoomType } from "@/lib/sample-data";

export const metadata: Metadata = {
  title: "Loại phòng & giá · ResortManagement",
};

export default function RoomTypesPage() {
  return (
    <>
      <PageHeader
        title="Loại phòng & giá"
        description="Sức chứa, giá ngày thường và cuối tuần của từng loại phòng."
      >
        <Button disabled>
          <Plus aria-hidden />
          Thêm loại phòng
        </Button>
      </PageHeader>

      <DataTable<RoomType>
        rows={roomTypes}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "code",
            phone: "meta",
            header: "Mã",
            cell: (row) => (
              <span className="font-mono text-xs">{row.code}</span>
            ),
          },
          {
            key: "name",
            phone: "title",
            header: "Tên loại phòng",
            cell: (row) => <span className="font-medium">{row.name}</span>,
          },
          {
            key: "bed",
            phone: "meta",
            header: "Giường",
            cell: (row) => row.bed,
          },
          {
            key: "capacity",
            header: "Sức chứa",
            align: "right",
            cell: (row) => `${row.capacity} khách`,
          },
          {
            key: "area",
            header: "Diện tích",
            align: "right",
            cell: (row) => `${row.area_m2} m²`,
          },
          {
            key: "rooms",
            header: "Số phòng",
            align: "right",
            cell: (row) =>
              rooms.filter((r) => r.room_type_id === row.id).length,
          },
          {
            key: "base",
            phone: "value",
            header: "Giá ngày thường",
            align: "right",
            cell: (row) => formatVND(row.base_rate),
          },
          {
            key: "weekend",
            header: "Giá cuối tuần",
            align: "right",
            cell: (row) => formatVND(row.weekend_rate),
          },
          {
            key: "status",
            phone: "meta",
            header: "Trạng thái",
            cell: (row) =>
              row.is_active ? (
                <StatusBadge label="Đang bán" tone="good" />
              ) : (
                <StatusBadge label="Ngừng bán" tone="neutral" />
              ),
          },
        ]}
      />
    </>
  );
}
