"use client";

import { Plus } from "lucide-react";
import { useDeferredValue, useState } from "react";

import { LIST_ABOVE_BUTTON } from "@/components/finance/delete-records";
import { Notice } from "@/components/finance/record-sheet";
import { FLOATING_BUTTON } from "@/components/inventory/parts";
import { DataTable } from "@/components/manager/data-table";
import { NavLink, NavPending } from "@/components/manager/nav-link";
import { SearchInput } from "@/components/manager/search-input";
import { StatusBadge } from "@/components/manager/status-badge";
import { useNewParam } from "@/components/manager/use-new-param";
import { useRowLimit } from "@/components/manager/use-row-limit";
import { ProductImage } from "@/components/purchasing/product-image";
import type { RequestCatalogs } from "@/components/purchasing/request-editor";
import { useRequestEditor } from "@/components/purchasing/use-request-editor";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDate, formatVND } from "@/lib/format";
import {
  PURCHASE_STATUS,
  withoutPrice,
  type PurchaseRequest,
  type PurchaseStatus,
} from "@/lib/purchasing/types";
import { matchesSearch } from "@/lib/search";
import { cn } from "@/lib/utils";

type Filter = PurchaseStatus | "all";
const FILTERS: Filter[] = ["pending", "approved", "rejected", "all"];

const matches = (request: PurchaseRequest, query: string) =>
  matchesSearch(
    `${request.number} ${request.title} ${request.created_by_name ?? ""} ${request.department ?? ""} ${request.items.map((item) => item.name).join(" ")}`,
    query,
  );

/** All purchase requests (FR-P04): what waits comes first. */
export function RequestsView({
  rows,
  catalogs,
  canRequest,
}: {
  rows: PurchaseRequest[];
  catalogs: RequestCatalogs;
  canRequest: boolean;
}) {
  const [notice, setNotice] = useState<string>();
  const [filter, setFilter] = useState<Filter>(() =>
    rows.some((row) => row.status === "pending") ? "pending" : "all",
  );
  const [query, setQuery] = useState("");
  const search = useDeferredValue(query);
  const requests = useRequestEditor(catalogs, setNotice);
  useNewParam(() => canRequest && requests.show({}), requests.load);

  const found = rows.filter((row) => !search || matches(row, search));
  const inTab = (tab: Filter) =>
    found.filter((row) => tab === "all" || row.status === tab);
  const shown = inTab(filter);
  const { visible, more } = useRowLimit(shown);

  return (
    <div className={cn("space-y-3", canRequest && LIST_ABOVE_BUTTON)}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchInput
          label="Tìm đề xuất"
          placeholder="Tìm tên hàng, số đề xuất, người lập"
          value={query}
          onValueChange={setQuery}
        />
        {canRequest ? (
          <Button
            className={FLOATING_BUTTON}
            onPointerEnter={requests.load}
            onClick={() => requests.open()}
          >
            <Plus aria-hidden />
            Tạo đề xuất
          </Button>
        ) : null}
      </div>

      <Tabs value={filter} onValueChange={(next) => setFilter(next as Filter)}>
        <TabsList>
          {FILTERS.map((tab) => (
            <TabsTrigger key={tab} value={tab}>
              {tab === "all" ? "Tất cả" : PURCHASE_STATUS[tab].label} (
              {inTab(tab).length})
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <Notice message={notice} />

      <DataTable<PurchaseRequest>
        rows={visible}
        rowKey={(row) => row.id}
        empty={
          rows.length === 0
            ? !canRequest
              ? "Chưa có đề xuất nào."
              : "Chưa có đề xuất nào. Bấm “Tạo đề xuất” rồi dán link hoặc danh sách cần mua."
            : "Không có đề xuất nào ở mục này."
        }
        footer={
          <div className="flex flex-wrap justify-between gap-x-6 gap-y-1">
            <span className="text-muted-foreground">
              {shown.length} đề xuất
            </span>
            <span className="font-medium tabular-nums">
              {formatVND(shown.reduce((sum, r) => sum + r.total_amount, 0))}
            </span>
          </div>
        }
        columns={[
          {
            key: "title",
            header: "Đề xuất",
            phone: "title",
            cell: (row) => <RequestLink row={row} />,
          },
          {
            key: "requester",
            header: "Người lập",
            phone: "meta",
            cell: (row) => (
              <span>
                <span className="block stacked:inline">
                  {row.created_by_name ?? "–"}
                </span>
                {row.department ? (
                  <span className="text-xs text-muted-foreground stacked:before:whitespace-pre stacked:before:content-['_·_']">
                    {row.department}
                  </span>
                ) : null}
              </span>
            ),
          },
          {
            key: "date",
            header: "Ngày",
            phone: "meta",
            cell: (row) => (
              <span className="whitespace-nowrap">
                {formatDate(row.request_date)}
              </span>
            ),
          },
          {
            key: "total",
            header: "Dự kiến",
            align: "right",
            phone: "value",
            cell: (row) => {
              const unknown = withoutPrice(row.items);
              return (
                <span>
                  <span className="block font-medium">
                    {formatVND(row.total_amount)}
                  </span>
                  {unknown > 0 ? (
                    <span className="block text-xs font-normal text-muted-foreground">
                      {unknown} món chưa có giá
                    </span>
                  ) : null}
                </span>
              );
            },
          },
          {
            key: "status",
            header: "Trạng thái",
            phone: "meta",
            cell: (row) => <StatusBadge {...PURCHASE_STATUS[row.status]} />,
          },
        ]}
      />
      {more}
      {requests.editor}
    </div>
  );
}

/** Opens the request; the whole cell can be tapped. */
function RequestLink({ row }: { row: PurchaseRequest }) {
  const picture = row.items.find((item) => item.image_url)?.image_url ?? null;
  return (
    <NavLink
      href={`/purchasing/${row.id}`}
      className="group flex items-center gap-3 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <ProductImage src={picture} className="size-10 max-[359px]:hidden" />
      <span className="min-w-0">
        <span className="line-clamp-2 font-medium whitespace-normal group-hover:underline">
          {row.title}
        </span>
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="font-mono">{row.number}</span>
          <span>· {row.items.length} món</span>
          <NavPending />
        </span>
      </span>
    </NavLink>
  );
}
