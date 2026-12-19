import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  SlidersHorizontal,
} from "lucide-react";
import type { Metadata } from "next";

import { DataTable } from "@/components/manager/data-table";
import { PageHeader } from "@/components/manager/page-header";
import { StatusBadge } from "@/components/manager/status-badge";
import { Button } from "@/components/ui/button";
import { DOC_STATUS, STOCK_DOC_TYPE, type StockDocType } from "@/lib/domain";
import { formatDate, formatVND } from "@/lib/format";
import { stockDocuments, type StockDocument } from "@/lib/sample-data";

export const metadata: Metadata = { title: "Phiếu kho · ResortManagement" };

const DOC_ICON: Record<StockDocType, typeof ArrowDownToLine> = {
  receipt: ArrowDownToLine,
  issue: ArrowUpFromLine,
  transfer: ArrowLeftRight,
  adjustment: SlidersHorizontal,
};

export default function StockDocumentsPage() {
  return (
    <>
      <PageHeader
        title="Phiếu kho"
        description="Nhập, xuất, chuyển kho và điều chỉnh sau kiểm kê. Phiếu đã ghi sổ không xóa được, chỉ hủy kèm lý do."
      >
        {(Object.keys(STOCK_DOC_TYPE) as StockDocType[]).map((type) => {
          const Icon = DOC_ICON[type];
          return (
            <Button key={type} variant="outline" disabled>
              <Icon aria-hidden />
              {STOCK_DOC_TYPE[type]}
            </Button>
          );
        })}
      </PageHeader>

      <DataTable<StockDocument>
        rows={stockDocuments}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "no",
            phone: "meta",
            header: "Số phiếu",
            cell: (row) => (
              <span className="font-mono text-xs">{row.doc_no}</span>
            ),
          },
          {
            key: "date",
            phone: "meta",
            header: "Ngày",
            cell: (row) => formatDate(row.doc_date),
          },
          {
            key: "type",
            phone: "title",
            header: "Loại",
            cell: (row) => {
              const Icon = DOC_ICON[row.doc_type];
              return (
                <span className="flex items-center gap-1.5">
                  <Icon
                    className="size-3.5 text-muted-foreground"
                    aria-hidden
                  />
                  {STOCK_DOC_TYPE[row.doc_type]}
                </span>
              );
            },
          },
          { key: "warehouse", header: "Kho", cell: (row) => row.warehouse },
          {
            key: "counterpart",
            header: "Đối tượng",
            cell: (row) => row.counterpart,
          },
          {
            key: "lines",
            header: "Số dòng",
            align: "right",
            cell: (row) => row.lines,
          },
          {
            key: "value",
            phone: "value",
            header: "Giá trị",
            align: "right",
            cell: (row) => formatVND(row.value),
          },
          { key: "by", header: "Người lập", cell: (row) => row.created_by },
          {
            key: "status",
            phone: "meta",
            header: "Trạng thái",
            cell: (row) => <StatusBadge {...DOC_STATUS[row.status]} />,
          },
        ]}
      />
    </>
  );
}
