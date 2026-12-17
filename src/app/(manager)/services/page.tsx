import { Plus } from "lucide-react";
import type { Metadata } from "next";

import { DataTable } from "@/components/manager/data-table";
import { PageHeader } from "@/components/manager/page-header";
import { StatusBadge } from "@/components/manager/status-badge";
import { Button } from "@/components/ui/button";
import { formatNumber, formatVND } from "@/lib/format";
import { services, type Service } from "@/lib/sample-data";

export const metadata: Metadata = { title: "Dịch vụ · ResortManagement" };

export default function ServicesPage() {
  return (
    <>
      <PageHeader
        title="Dịch vụ"
        description="Ăn uống, spa, di chuyển và hoạt động. Dịch vụ khách dùng được cộng vào hóa đơn lưu trú."
      >
        <Button disabled>
          <Plus aria-hidden />
          Thêm dịch vụ
        </Button>
      </PageHeader>

      <DataTable<Service>
        rows={services}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "name",
            header: "Dịch vụ",
            cell: (row) => <span className="font-medium">{row.name}</span>,
          },
          { key: "category", header: "Nhóm", cell: (row) => row.category },
          {
            key: "price",
            header: "Đơn giá",
            align: "right",
            cell: (row) => `${formatVND(row.price)} / ${row.unit}`,
          },
          {
            key: "used",
            header: "Đã dùng tháng này",
            align: "right",
            cell: (row) => `${formatNumber(row.used_this_month)} ${row.unit}`,
          },
          {
            key: "revenue",
            header: "Doanh thu tháng",
            align: "right",
            cell: (row) => formatVND(row.price * row.used_this_month),
          },
          {
            key: "status",
            header: "Trạng thái",
            cell: (row) =>
              row.is_active ? (
                <StatusBadge label="Đang bán" tone="good" />
              ) : (
                <StatusBadge label="Tạm ngưng" tone="neutral" />
              ),
          },
        ]}
      />
    </>
  );
}
