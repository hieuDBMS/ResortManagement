"use client";

import { Download, ExternalLink, Plus, Printer } from "lucide-react";
import QRCode from "qrcode";
import {
  useEffect,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";

import {
  addPlaces,
  deletePlace,
  renewPlaceCode,
  setPlaceActive,
} from "@/app/(manager)/menu/actions";
import { ask } from "@/components/manager/ask";
import { LIST_ABOVE_BUTTON } from "@/components/finance/delete-records";
import {
  errorProps,
  Field,
  FormFooter,
  FormMessage,
  NativeSelect,
  SlowNote,
} from "@/components/finance/fields";
import {
  Notice,
  RecordSheet,
  RowActions,
} from "@/components/finance/record-sheet";
import { useSubmit } from "@/components/finance/use-submit";
import { FLOATING_BUTTON } from "@/components/inventory/parts";
import { BrandMark, RESORT_NAME } from "@/components/manager/brand";
import { DataTable } from "@/components/manager/data-table";
import { StatusBadge } from "@/components/manager/status-badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { placeName, type MenuPlace } from "@/lib/menu/types";
import { cn } from "@/lib/utils";

/** What every printed card says under the code, in the guests' usual languages. */
const SCAN_LINE =
  "Quét để gọi món · Scan to order · 주문하기 · 注文はこちら · 扫码点餐";

/**
 * The address in a QR code. NEXT_PUBLIC_SITE_URL names the public site, so that codes
 * printed from a computer on the dev server still open the real menu.
 */
function siteOrigin(): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") ||
    window.location.origin
  );
}

/** The origin does not change while the page is open. */
const noChange = () => () => {};

export const menuUrl = (origin: string, token: string) =>
  `${origin}/m/${token}`;

const isLocal = (origin: string) =>
  /\/\/(localhost|127\.|192\.168\.|10\.)/.test(origin);

/** Tables and rooms with their QR codes (FR-Q07). */
export function PlacesView({
  places,
  canEdit,
}: {
  places: MenuPlace[];
  canEdit: boolean;
}) {
  const [notice, setNotice] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [showing, setShowing] = useState<MenuPlace | null>(null);
  const [printing, setPrinting] = useState<MenuPlace[] | null>(null);
  const origin = useSyncExternalStore(noChange, siteOrigin, () => "");
  const [, startTransition] = useTransition();

  const run = (work: () => Promise<{ message?: string }>) =>
    startTransition(async () => {
      try {
        setNotice((await work()).message);
      } catch {
        setNotice("Mất kết nối. Kiểm tra mạng rồi thử lại.");
      }
    });

  const active = places.filter((place) => place.is_active);

  return (
    <div className={cn("space-y-4", canEdit && LIST_ABOVE_BUTTON)}>
      <div className="flex items-center gap-2 print:hidden">
        <p className="flex-1 text-sm">
          <span className="font-semibold tabular-nums">{active.length}</span> mã
          đang dùng
        </p>
        <Button
          variant="outline"
          disabled={active.length === 0}
          onClick={() => setPrinting(active)}
        >
          <Printer aria-hidden />
          In tất cả mã QR
        </Button>
        {canEdit ? (
          <Button className={FLOATING_BUTTON} onClick={() => setAdding(true)}>
            <Plus aria-hidden />
            Thêm bàn, phòng
          </Button>
        ) : null}
      </div>
      {origin && isLocal(origin) ? (
        <p
          role="status"
          className="rounded-lg border border-status-warning/40 bg-status-warning/10 p-3 text-sm print:hidden"
        >
          Mã QR đang trỏ tới {origin}, khách ở ngoài không mở được. Đặt
          NEXT_PUBLIC_SITE_URL là địa chỉ thật của trang web, hoặc in mã từ
          trang web thật.
        </p>
      ) : null}
      <div className="print:hidden">
        <Notice message={notice} />
      </div>

      <div className="print:hidden">
        <DataTable<MenuPlace>
          rows={places}
          rowKey={(place) => place.id}
          empty={
            canEdit
              ? "Chưa có bàn, phòng nào. Bấm “Thêm bàn, phòng”, ví dụ bàn 1-20 và phòng 101-110."
              : "Chưa có bàn, phòng nào."
          }
          columns={[
            {
              key: "name",
              header: "Bàn, phòng",
              phone: "title",
              cell: (place) => (
                <>
                  <span className="font-medium">
                    {placeName(place.kind, place.label)}
                  </span>
                  {/* Beside the button on a phone: twenty places, one swipe. */}
                  <span className="mt-1 block unstacked:hidden">
                    <PlaceStatus place={place} />
                  </span>
                </>
              ),
            },
            {
              key: "status",
              header: "Mã QR",
              phone: "hidden",
              cell: (place) => <PlaceStatus place={place} />,
            },
            {
              key: "show",
              header: "",
              align: "right",
              phone: "value",
              cell: (place) => (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowing(place)}
                >
                  Xem mã
                </Button>
              ),
            },
            ...(canEdit
              ? [
                  {
                    key: "actions",
                    header: "",
                    align: "right" as const,
                    // In line with the button beside it, not with a line of text.
                    className: "w-10 stacked:my-0",
                    phone: "action" as const,
                    cell: (place: MenuPlace) => (
                      <RowActions
                        label={placeName(place.kind, place.label)}
                        actions={[
                          {
                            label: "In mã này",
                            onSelect: () => setPrinting([place]),
                          },
                          {
                            label: place.is_active ? "Khóa mã" : "Mở lại mã",
                            onSelect: () =>
                              run(() =>
                                setPlaceActive(place.id, !place.is_active),
                              ),
                          },
                          {
                            label: "Đổi mã mới",
                            onSelect: async () => {
                              const sure = await ask({
                                title: `Đổi mã của ${placeName(place.kind, place.label)}?`,
                                text: "Mã đã in sẽ không dùng được nữa, phải in và dán mã mới.",
                                yes: "Đổi mã mới",
                                destructive: true,
                              });
                              if (sure) run(() => renewPlaceCode(place.id));
                            },
                          },
                          {
                            label: "Xóa",
                            destructive: true,
                            onSelect: async () => {
                              const sure = await ask({
                                title: `Xóa ${placeName(place.kind, place.label)}?`,
                                text: "Mã đã in của chỗ này sẽ không mở được thực đơn nữa.",
                                yes: "Xóa",
                                destructive: true,
                              });
                              if (sure) run(() => deletePlace(place.id));
                            },
                          },
                        ]}
                      />
                    ),
                  },
                ]
              : []),
          ]}
        />
      </div>

      {adding ? (
        <AddPlaces
          onClose={() => setAdding(false)}
          onDone={(message) => {
            setAdding(false);
            setNotice(message);
          }}
        />
      ) : null}
      {showing && origin ? (
        <QrDialog
          place={showing}
          origin={origin}
          onClose={() => setShowing(null)}
        />
      ) : null}
      {printing && origin ? (
        <QrSheet
          places={printing}
          origin={origin}
          onDone={() => setPrinting(null)}
        />
      ) : null}
    </div>
  );
}

const PlaceStatus = ({ place }: { place: MenuPlace }) =>
  place.is_active ? (
    <StatusBadge label="Đang dùng" tone="good" />
  ) : (
    <StatusBadge label="Đã khóa" tone="neutral" />
  );

function AddPlaces({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: (message?: string) => void;
}) {
  const { state, pending, onSubmit, errors } = useSubmit(addPlaces, (result) =>
    onDone(result.message),
  );
  return (
    <RecordSheet
      open
      onOpenChange={(open) => !open && !pending && onClose()}
      title="Thêm bàn, phòng"
      description="Mỗi bàn, phòng có một mã QR riêng."
    >
      <form
        onSubmit={onSubmit}
        noValidate
        className="flex flex-1 flex-col gap-4 px-4"
      >
        <Field id="kind" label="Loại" error={errors.kind}>
          <NativeSelect
            id="kind"
            name="kind"
            defaultValue="table"
            options={[
              { value: "table", label: "Bàn ở nhà hàng" },
              { value: "room", label: "Phòng nghỉ" },
            ]}
          />
        </Field>
        <Field id="labels" label="Số bàn hoặc số phòng" error={errors.labels}>
          <Textarea
            id="labels"
            name="labels"
            rows={3}
            placeholder="1-20, VIP 1, Sân vườn"
            {...errorProps("labels", errors.labels)}
          />
        </Field>
        <p className="text-xs text-muted-foreground">
          Dấu gạch là một dãy: “1-20” là 20 bàn, “101-110” là 10 phòng. Cách
          nhau bằng dấu phẩy.
        </p>
        <div aria-hidden className="-mt-4 flex-1" />
        <FormFooter>
          <FormMessage ok={state.ok} message={state.message} />
          <SlowNote pending={pending} />
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Đang thêm..." : "Thêm"}
          </Button>
        </FormFooter>
      </form>
    </RecordSheet>
  );
}

/** The code as an SVG picture, made in this browser. */
function useQrSvg(url: string) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    QRCode.toString(url, {
      type: "svg",
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#0e2a22", light: "#ffffff" },
    }).then((text) => current && setSvg(text));
    return () => {
      current = false;
    };
  }, [url]);
  return svg;
}

function QrDialog({
  place,
  origin,
  onClose,
}: {
  place: MenuPlace;
  origin: string;
  onClose: () => void;
}) {
  const url = menuUrl(origin, place.token);
  const svg = useQrSvg(url);
  const name = placeName(place.kind, place.label);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{name}</DialogTitle>
          <DialogDescription>
            {place.is_active
              ? "Khách quét mã này để xem thực đơn và gọi món."
              : "Mã này đang khóa: khách quét sẽ thấy mã không còn dùng."}
          </DialogDescription>
        </DialogHeader>
        <div
          className="mx-auto aspect-square w-full max-w-64 [&>svg]:size-full"
          // The SVG comes from the qrcode library, not from a user.
          dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
        />
        <p className="text-center text-xs break-all text-muted-foreground">
          {url}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" asChild>
            <a href={url} target="_blank" rel="noreferrer">
              <ExternalLink aria-hidden />
              Mở thử
            </a>
          </Button>
          <Button
            variant="outline"
            onClick={async () => {
              const href = await QRCode.toDataURL(url, {
                width: 1024,
                margin: 2,
                errorCorrectionLevel: "M",
              });
              const link = document.createElement("a");
              link.href = href;
              link.download = `QR ${name}.png`;
              link.click();
            }}
          >
            <Download aria-hidden />
            Tải ảnh PNG
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Cards to cut out and stand on the tables, six to an A4 page; printed at once. */
function QrSheet({
  places,
  origin,
  onDone,
}: {
  places: MenuPlace[];
  origin: string;
  onDone: () => void;
}) {
  const [ready, setReady] = useState(0);
  useEffect(() => {
    if (ready < places.length) return;
    const after = () => onDone();
    window.addEventListener("afterprint", after, { once: true });
    window.print();
    return () => window.removeEventListener("afterprint", after);
  }, [ready, places.length, onDone]);

  return (
    <div className="hidden grid-cols-2 gap-[6mm] [page:request] print:grid">
      {places.map((place) => (
        <QrCard
          key={place.id}
          place={place}
          origin={origin}
          onReady={() => setReady((n) => n + 1)}
        />
      ))}
    </div>
  );
}

function QrCard({
  place,
  origin,
  onReady,
}: {
  place: MenuPlace;
  origin: string;
  onReady: () => void;
}) {
  const svg = useQrSvg(menuUrl(origin, place.token));
  useEffect(() => {
    if (svg) onReady();
    // Once per card.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(svg)]);
  return (
    <div className="flex h-[88mm] break-inside-avoid flex-col items-center justify-between rounded-[4mm] border-2 border-black/80 p-[5mm] text-black">
      <div className="flex items-center gap-2">
        <BrandMark className="size-7" />
        <span className="font-display text-base font-semibold">
          {RESORT_NAME}
        </span>
      </div>
      <div
        className="aspect-square h-[48mm] [&>svg]:size-full"
        dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
      />
      <div className="text-center">
        <p className="font-display text-2xl font-bold">
          {placeName(place.kind, place.label)}
        </p>
        <p className="text-[8pt] leading-tight">{SCAN_LINE}</p>
      </div>
    </div>
  );
}
