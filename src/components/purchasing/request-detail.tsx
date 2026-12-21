"use client";

import {
  ChevronLeft,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  Pencil,
  Printer,
  Share2,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { Notice } from "@/components/finance/record-sheet";
import { DataTable } from "@/components/manager/data-table";
import { NavLink } from "@/components/manager/nav-link";
import { StatusBadge } from "@/components/manager/status-badge";
import {
  DecisionBar,
  DeleteRequestDialog,
  NextRequestLink,
  type NextRequest,
} from "@/components/purchasing/decision";
import { ProductImage } from "@/components/purchasing/product-image";
import type { RequestCatalogs } from "@/components/purchasing/request-editor";
import { useRequestEditor } from "@/components/purchasing/use-request-editor";
import { Button } from "@/components/ui/button";
import type { UserRole } from "@/lib/domain";
import { downloadFile } from "@/lib/finance/export-client";
import { formatQuantity } from "@/lib/finance/items";
import { formatDate, formatDateTime, formatVND } from "@/lib/format";
import {
  lineAmount,
  permissionsFor,
  PURCHASE_STATUS,
  shopOf,
  withoutPrice,
  type PurchaseItem,
  type PurchaseRequest,
} from "@/lib/purchasing/types";
import { cn } from "@/lib/utils";

/** One purchase request: what the manager reads, prints and decides on. */
export function RequestDetail({
  request,
  catalogs,
  user,
  next = null,
}: {
  request: PurchaseRequest;
  catalogs: RequestCatalogs;
  user: { id: string; role: UserRole };
  /** Another request that waits, for who may decide. */
  next?: NextRequest | null;
}) {
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  const [deleting, setDeleting] = useState(false);
  const editor = useRequestEditor(catalogs, setNotice);
  const may = permissionsFor(request, user);
  const unknown = withoutPrice(request.items);
  const pending = request.status === "pending";
  const goOn = may.decide && !pending ? next : null;

  return (
    // Room for the bar with the two buttons on a phone.
    <div
      className={cn(
        "space-y-4 print:[page:request]",
        may.decide && pending && "max-lg:pb-20",
        goOn && "max-lg:pb-28",
      )}
    >
      <NavLink
        href="/purchasing"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground print:hidden pointer-coarse:min-h-11"
      >
        <ChevronLeft aria-hidden className="size-4" />
        Tất cả đề xuất
      </NavLink>

      <header className="space-y-3">
        <div className="space-y-1.5">
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span className="font-mono">{request.number}</span>
            <StatusBadge {...PURCHASE_STATUS[request.status]} />
          </p>
          <h1 className="text-xl font-semibold tracking-tight wrap-anywhere sm:text-2xl">
            {request.title}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <ShareButton request={request} onMessage={setNotice} />
          <ExportButton request={request} onMessage={setNotice} />
          <Button variant="outline" onClick={() => window.print()}>
            <Printer aria-hidden />
            In / PDF
          </Button>
          {may.edit ? (
            <Button
              variant="outline"
              onPointerEnter={editor.load}
              onClick={() => editor.open({ request })}
            >
              <Pencil aria-hidden />
              Sửa
            </Button>
          ) : null}
          {may.remove ? (
            <Button
              variant="outline"
              className="text-destructive hover:text-destructive"
              onClick={() => setDeleting(true)}
            >
              <Trash2 aria-hidden />
              Xóa
            </Button>
          ) : null}
        </div>
        <div className="-mt-2 mb-2 print:hidden">
          <Notice message={notice} />
        </div>
      </header>

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem] print:block print:space-y-4 print:[&_tr]:break-inside-avoid">
        <aside className="space-y-4 rounded-xl border bg-card p-4 lg:sticky lg:top-18 lg:order-last">
          <div>
            <p className="text-sm text-muted-foreground">Tổng dự kiến</p>
            <p className="text-2xl font-semibold tracking-tight tabular-nums">
              {formatVND(request.total_amount)}
            </p>
            {unknown > 0 ? (
              <p className="text-sm text-muted-foreground">
                Chưa gồm {unknown} món chưa có giá
              </p>
            ) : null}
          </div>
          {request.decided_at ? (
            <div className="space-y-1 rounded-lg bg-muted/60 p-3 text-sm">
              <p>
                <span className="font-medium">
                  {PURCHASE_STATUS[request.status].label}
                </span>{" "}
                bởi {request.decided_by_name ?? "người duyệt"},{" "}
                {formatDateTime(request.decided_at)}
              </p>
              {request.decision_note ? (
                <p className="wrap-anywhere whitespace-pre-line">
                  {request.decision_note}
                </p>
              ) : null}
            </div>
          ) : null}
          {may.decide ? (
            // A new version starts without the message of the last one.
            <DecisionBar
              key={request.version}
              request={request}
              onDone={setNotice}
            />
          ) : pending ? (
            <p className="text-sm text-muted-foreground print:hidden">
              Đang chờ duyệt. Gửi link này để người duyệt mở nhanh.
            </p>
          ) : null}
          {goOn ? <NextRequestLink next={goOn} /> : null}
          <dl className="grid gap-3 border-t pt-4 text-sm max-lg:grid-cols-2">
            <Fact label="Người đề xuất">{request.created_by_name}</Fact>
            <Fact label="Ngày đề xuất">{formatDate(request.request_date)}</Fact>
            <Fact label="Bộ phận">{request.department}</Fact>
            <Fact label="Cần trước ngày">
              {request.needed_by ? formatDate(request.needed_by) : null}
            </Fact>
            <Fact label="Lý do" wide>
              {request.reason}
            </Fact>
          </dl>
        </aside>

        <DataTable<PurchaseItem & { index: number }>
          rows={request.items.map((item, index) => ({ ...item, index }))}
          rowKey={(item) => String(item.index)}
          footer={
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">
                {request.items.length} món
              </span>
              <span className="font-semibold tabular-nums">
                {formatVND(request.total_amount)}
              </span>
            </div>
          }
          columns={[
            {
              key: "name",
              header: "Hàng cần mua",
              phone: "title",
              cell: (item) => <ItemName item={item} />,
            },
            {
              key: "quantity",
              header: "Số lượng",
              align: "right",
              cell: (item) => <span>{formatQuantity(item)}</span>,
            },
            {
              key: "price",
              header: "Đơn giá",
              align: "right",
              cell: (item) => (
                <span>
                  {item.unit_price === null
                    ? "Chưa có giá"
                    : formatVND(item.unit_price)}
                </span>
              ),
            },
            {
              key: "amount",
              header: "Thành tiền",
              align: "right",
              phone: "value",
              cell: (item) => {
                const amount = lineAmount(item);
                return (
                  <span className="font-medium">
                    {amount === null ? "–" : formatVND(amount)}
                  </span>
                );
              },
            },
          ]}
        />
      </div>

      {/* Signed on paper where the accountant asks for it. */}
      <div className="hidden break-inside-avoid grid-cols-2 pt-6 text-center text-sm print:grid">
        {["Người đề xuất", "Người duyệt"].map((role) => (
          <div key={role} className="h-32">
            <p className="font-medium">{role}</p>
            <p className="text-xs">(Ký, ghi rõ họ tên)</p>
          </div>
        ))}
      </div>

      {editor.editor}
      {deleting ? (
        <DeleteRequestDialog
          request={request}
          onClose={() => setDeleting(false)}
          onDone={() => router.replace("/purchasing")}
        />
      ) : null}
    </div>
  );
}

function Fact({
  label,
  wide,
  children,
}: {
  label: string;
  wide?: boolean;
  children: ReactNode;
}) {
  if (!children) return null;
  return (
    <div className={cn("min-w-0", wide && "max-lg:col-span-2")}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="wrap-anywhere whitespace-pre-line">{children}</dd>
    </div>
  );
}

function ItemName({ item }: { item: PurchaseItem }) {
  return (
    <span className="flex items-start gap-3">
      <ProductImage src={item.image_url} className="md:size-14" />
      <span className="min-w-0 space-y-0.5 wrap-anywhere whitespace-normal">
        <span className="block font-medium">{item.name}</span>
        {item.note ? (
          <span className="block text-xs text-muted-foreground">
            {item.note}
          </span>
        ) : null}
        {item.url ? (
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-sm text-xs font-medium underline underline-offset-4 outline-none hover:no-underline focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-10"
          >
            Xem tại {shopOf(item.url)}
            <ExternalLink aria-hidden className="size-3" />
          </a>
        ) : null}
      </span>
    </span>
  );
}

/** Sends the address of this screen, e.g. to the manager over Zalo. */
function ShareButton({
  request,
  onMessage,
}: {
  request: PurchaseRequest;
  onMessage: (message: string) => void;
}) {
  async function share() {
    const url = `${window.location.origin}/purchasing/${request.id}`;
    const title = `Đề xuất ${request.number}: ${request.title}`;
    // Phones have a sheet with all apps; on a computer copying is quicker.
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title, text: title, url });
      } catch {
        // Closed without sending.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      onMessage("Đã chép link. Dán vào Zalo hoặc email để gửi.");
    } catch {
      onMessage(`Không chép được, hãy chép tay: ${url}`);
    }
  }
  return (
    <Button variant="outline" onClick={share}>
      <Share2 aria-hidden />
      Gửi link
    </Button>
  );
}

function ExportButton({
  request,
  onMessage,
}: {
  request: PurchaseRequest;
  onMessage: (message?: string) => void;
}) {
  const [pending, setPending] = useState(false);
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        onMessage(
          await downloadFile(
            `/purchasing/${request.id}/export`,
            "de-xuat-mua-hang.xlsx",
          ),
        );
        setPending(false);
      }}
    >
      {pending ? (
        <Loader2 aria-hidden className="animate-spin" />
      ) : (
        <FileSpreadsheet aria-hidden />
      )}
      Xuất Excel
    </Button>
  );
}
