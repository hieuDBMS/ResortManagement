import { Plus, Search } from "lucide-react";
import type { Metadata } from "next";

import { DataTable } from "@/components/manager/data-table";
import { PageHeader } from "@/components/manager/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate, formatVND } from "@/lib/format";
import { guests, type Guest } from "@/lib/sample-data";

export const metadata: Metadata = { title: "Khách hàng · ResortManagement" };

export default function GuestsPage() {
  return (
    <>
      <PageHeader
        title="Khách hàng"
        description="Hồ sơ khách, thông tin liên hệ và lịch sử lưu trú."
      >
        <Button disabled>
          <Plus aria-hidden />
          Thêm khách
        </Button>
      </PageHeader>

      <div className="relative mb-4 max-w-sm">
        <Search
          aria-hidden
          className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          placeholder="Tìm theo tên, số điện thoại, email..."
          aria-label="Tìm khách"
          className="pl-8"
          disabled
        />
      </div>

      <DataTable<Guest>
        rows={guests}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "name",
            header: "Họ tên",
            cell: (row) => (
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium">{row.full_name}</span>
                {row.tags.map((tag) => (
                  <Badge key={tag} variant="secondary">
                    {tag}
                  </Badge>
                ))}
              </span>
            ),
          },
          {
            key: "phone",
            header: "Điện thoại",
            cell: (row) => (
              <span className="whitespace-nowrap">{row.phone}</span>
            ),
          },
          { key: "email", header: "Email", cell: (row) => row.email },
          {
            key: "nationality",
            header: "Quốc tịch",
            cell: (row) => row.nationality,
          },
          {
            key: "stays",
            header: "Số lần ở",
            align: "right",
            cell: (row) => row.stays,
          },
          {
            key: "spent",
            header: "Tổng chi tiêu",
            align: "right",
            cell: (row) => formatVND(row.total_spent),
          },
          {
            key: "last",
            header: "Lần gần nhất",
            align: "right",
            cell: (row) => (row.last_stay ? formatDate(row.last_stay) : "—"),
          },
        ]}
      />
    </>
  );
}
