import { Plus } from "lucide-react";
import type { Metadata } from "next";

import { DataTable } from "@/components/manager/data-table";
import { PageHeader } from "@/components/manager/page-header";
import { Button } from "@/components/ui/button";
import { formatDate, formatVND } from "@/lib/format";
import { suppliers, type Supplier } from "@/lib/sample-data";

export const metadata: Metadata = { title: "Nhà cung cấp · ResortManagement" };

export default function SuppliersPage() {
  const payable = suppliers.reduce((sum, s) => sum + s.payable, 0);

  return (
    <>
      <PageHeader
        title="Nhà cung cấp"
        description="Thông tin liên hệ, mã số thuế, hạn thanh toán và công nợ phải trả."
      >
        <Button disabled>
          <Plus aria-hidden />
          Thêm nhà cung cấp
        </Button>
      </PageHeader>

      <DataTable<Supplier>
        rows={suppliers}
        rowKey={(row) => row.id}
        footer={
          <div className="flex justify-between">
            <span className="text-muted-foreground">
              {suppliers.length} nhà cung cấp
            </span>
            <span className="font-medium tabular-nums">
              Tổng phải trả {formatVND(payable)}
            </span>
          </div>
        }
        columns={[
          {
            key: "name",
            phone: "title",
            header: "Tên",
            cell: (row) => <span className="font-medium">{row.name}</span>,
          },
          {
            key: "category",
            phone: "meta",
            header: "Nhóm hàng",
            cell: (row) => row.category,
          },
          {
            key: "tax",
            header: "Mã số thuế",
            cell: (row) => (
              <span className="font-mono text-xs">{row.tax_code}</span>
            ),
          },
          {
            key: "phone",
            header: "Điện thoại",
            cell: (row) => (
              <span className="whitespace-nowrap">{row.phone}</span>
            ),
          },
          {
            key: "terms",
            header: "Hạn thanh toán",
            align: "right",
            cell: (row) => `${row.payment_terms_days} ngày`,
          },
          {
            key: "last",
            header: "Mua gần nhất",
            align: "right",
            cell: (row) => formatDate(row.last_purchase),
          },
          {
            key: "payable",
            phone: "value",
            header: "Phải trả",
            align: "right",
            cell: (row) => formatVND(row.payable),
          },
        ]}
      />
    </>
  );
}
