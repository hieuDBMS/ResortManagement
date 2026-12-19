import { ArrowRight, Plus } from "lucide-react";
import type { Metadata } from "next";

import { DataTable } from "@/components/manager/data-table";
import { PageHeader } from "@/components/manager/page-header";
import { Button } from "@/components/ui/button";
import { formatDate, formatVND } from "@/lib/format";
import { transfers, type Transfer } from "@/lib/sample-data";

export const metadata: Metadata = { title: "Chuyển quỹ · ResortManagement" };

export default function TransfersPage() {
  return (
    <>
      <PageHeader
        title="Chuyển quỹ"
        description="Nộp tiền mặt vào ngân hàng, rút tiền, chuyển giữa các quỹ. Không tính là thu hay chi."
      >
        <Button disabled>
          <Plus aria-hidden />
          Tạo phiếu chuyển
        </Button>
      </PageHeader>

      <DataTable<Transfer>
        rows={transfers}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "date",
            phone: "meta",
            header: "Ngày",
            cell: (row) => formatDate(row.txn_date),
          },
          {
            key: "route",
            phone: "title",
            header: "Từ → Đến",
            cell: (row) => (
              <span className="flex items-center gap-1.5 font-medium">
                {row.from_account}
                <ArrowRight
                  className="size-3.5 text-muted-foreground"
                  aria-label="sang"
                />
                {row.to_account}
              </span>
            ),
          },
          {
            key: "note",
            phone: "meta",
            header: "Ghi chú",
            cell: (row) => row.note,
          },
          { key: "by", header: "Người lập", cell: (row) => row.created_by },
          {
            key: "amount",
            phone: "value",
            header: "Số tiền",
            align: "right",
            cell: (row) => (
              <span className="font-medium">{formatVND(row.amount)}</span>
            ),
          },
        ]}
      />
    </>
  );
}
