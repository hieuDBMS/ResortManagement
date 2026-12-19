import { Plus } from "lucide-react";
import type { Metadata } from "next";

import { DataTable } from "@/components/manager/data-table";
import { PageHeader } from "@/components/manager/page-header";
import { StatusBadge } from "@/components/manager/status-badge";
import { Button } from "@/components/ui/button";
import { formatNumber, formatVND } from "@/lib/format";
import { items, type Item } from "@/lib/sample-data";

export const metadata: Metadata = { title: "Mặt hàng · ResortManagement" };

export default function ItemsPage() {
  return (
    <>
      <PageHeader
        title="Mặt hàng"
        description="Danh mục vật tư, đơn vị tính và quy đổi (ví dụ 1 thùng = 24 lon)."
      >
        <Button disabled>
          <Plus aria-hidden />
          Thêm mặt hàng
        </Button>
      </PageHeader>

      <DataTable<Item>
        rows={items}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "sku",
            phone: "meta",
            header: "Mã",
            cell: (row) => <span className="font-mono text-xs">{row.sku}</span>,
          },
          {
            key: "name",
            phone: "title",
            header: "Tên mặt hàng",
            cell: (row) => <span className="font-medium">{row.name}</span>,
          },
          {
            key: "category",
            phone: "meta",
            header: "Nhóm",
            cell: (row) => row.category,
          },
          { key: "unit", header: "Đơn vị gốc", cell: (row) => row.base_unit },
          {
            key: "conversion",
            header: "Quy đổi mua",
            cell: (row) =>
              row.purchase_unit ? (
                `1 ${row.purchase_unit} = ${formatNumber(row.factor!)} ${row.base_unit}`
              ) : (
                <span className="text-muted-foreground">—</span>
              ),
          },
          {
            key: "min",
            header: "Tồn tối thiểu",
            align: "right",
            cell: (row) => formatNumber(row.min_stock),
          },
          {
            key: "cost",
            phone: "value",
            header: "Giá BQ",
            align: "right",
            cell: (row) => formatVND(row.avg_cost),
          },
          {
            key: "expiry",
            header: "Theo dõi hạn",
            cell: (row) => (row.track_expiry ? "Có" : "Không"),
          },
          {
            key: "status",
            phone: "meta",
            header: "Trạng thái",
            cell: (row) =>
              row.is_active ? (
                <StatusBadge label="Đang dùng" tone="good" />
              ) : (
                <StatusBadge label="Ngừng dùng" tone="neutral" />
              ),
          },
        ]}
      />
    </>
  );
}
