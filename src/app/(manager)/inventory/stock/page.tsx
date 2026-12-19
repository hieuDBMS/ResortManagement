import type { Metadata } from "next";

import { DataTable } from "@/components/manager/data-table";
import { PageHeader } from "@/components/manager/page-header";
import { StatTile } from "@/components/manager/stat-tile";
import { StatusBadge } from "@/components/manager/status-badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  formatDate,
  formatNumber,
  formatVND,
  nightsBetween,
} from "@/lib/format";
import {
  SAMPLE_TODAY,
  items,
  stockBalances,
  stockByItem,
  warehouses,
} from "@/lib/sample-data";

export const metadata: Metadata = { title: "Tồn kho · ResortManagement" };

/** Lots expiring within this many days are flagged. */
const EXPIRY_WARNING_DAYS = 30;

type Row = ReturnType<typeof stockByItem>[number];

export default function StockPage() {
  const rows = stockByItem().filter((row) => row.item.is_active);
  const totalValue = rows.reduce((sum, row) => sum + row.value, 0);
  const low = rows.filter((row) => row.isLow);
  const expiring = rows.filter(
    (row) =>
      row.nearestExpiry &&
      nightsBetween(SAMPLE_TODAY, row.nearestExpiry) <= EXPIRY_WARNING_DAYS,
  );

  return (
    <>
      <PageHeader
        title="Tồn kho"
        description="Tồn kho chỉ thay đổi qua phiếu kho đã ghi sổ và không bao giờ âm."
      />

      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <StatTile
          label="Giá trị tồn kho"
          value={formatVND(totalValue)}
          hint="Theo giá bình quân"
        />
        <StatTile
          label="Dưới mức tối thiểu"
          value={`${low.length} mặt hàng`}
          hint="Cần đặt thêm hàng"
        />
        <StatTile
          label="Sắp hết hạn"
          value={`${expiring.length} mặt hàng`}
          hint={`Hết hạn trong ${EXPIRY_WARNING_DAYS} ngày tới`}
        />
      </div>

      <Tabs defaultValue="all">
        <TabsList>
          <TabsTrigger value="all">Tất cả kho</TabsTrigger>
          {warehouses.map((wh) => (
            <TabsTrigger key={wh.id} value={wh.id}>
              {wh.name}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="all" className="mt-4">
          <StockTable rows={rows} />
        </TabsContent>
        {warehouses.map((wh) => (
          <TabsContent key={wh.id} value={wh.id} className="mt-4">
            <StockTable
              rows={stockBalances
                .filter((b) => b.warehouse_id === wh.id)
                .map((b) => {
                  const item = items.find((i) => i.id === b.item_id)!;
                  return {
                    item,
                    qty: b.qty,
                    value: b.qty * item.avg_cost,
                    isLow: false,
                    nearestExpiry: b.nearest_expiry,
                  };
                })}
              perWarehouse
            />
          </TabsContent>
        ))}
      </Tabs>
    </>
  );
}

function StockTable({
  rows,
  perWarehouse = false,
}: {
  rows: Row[];
  perWarehouse?: boolean;
}) {
  return (
    <DataTable<Row>
      rows={rows}
      rowKey={(row) => row.item.id}
      empty="Kho này chưa có hàng."
      columns={[
        {
          key: "sku",
          phone: "meta" as const,
          header: "Mã",
          cell: (row) => (
            <span className="font-mono text-xs">{row.item.sku}</span>
          ),
        },
        {
          key: "name",
          phone: "title" as const,
          header: "Mặt hàng",
          cell: (row) => <span className="font-medium">{row.item.name}</span>,
        },
        {
          key: "category",
          phone: "meta" as const,
          header: "Nhóm",
          cell: (row) => row.item.category,
        },
        {
          key: "qty",
          phone: "value" as const,
          header: "Tồn",
          align: "right",
          cell: (row) => `${formatNumber(row.qty)} ${row.item.base_unit}`,
        },
        ...(perWarehouse
          ? []
          : [
              {
                key: "min",
                header: "Tối thiểu",
                align: "right" as const,
                cell: (row: Row) => formatNumber(row.item.min_stock),
              },
            ]),
        {
          key: "cost",
          header: "Giá BQ",
          align: "right",
          cell: (row) => formatVND(row.item.avg_cost),
        },
        {
          key: "value",
          header: "Giá trị",
          align: "right",
          cell: (row) => formatVND(row.value),
        },
        {
          key: "expiry",
          header: "Hạn gần nhất",
          cell: (row) => {
            if (!row.nearestExpiry)
              return <span className="text-muted-foreground">—</span>;
            const days = nightsBetween(SAMPLE_TODAY, row.nearestExpiry);
            return days <= EXPIRY_WARNING_DAYS ? (
              <StatusBadge
                label={`${formatDate(row.nearestExpiry)} · còn ${days} ngày`}
                tone="serious"
              />
            ) : (
              formatDate(row.nearestExpiry)
            );
          },
        },
        ...(perWarehouse
          ? []
          : [
              {
                key: "status",
                phone: "meta" as const,
                header: "Tình trạng",
                cell: (row: Row) =>
                  row.isLow ? (
                    <StatusBadge label="Dưới tối thiểu" tone="warning" />
                  ) : (
                    <StatusBadge label="Đủ hàng" tone="good" />
                  ),
              },
            ]),
      ]}
    />
  );
}
