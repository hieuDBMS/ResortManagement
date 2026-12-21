"use client";

import { ExternalLink, Loader2, Trash2 } from "lucide-react";
import type { ReactNode } from "react";

import { MoneyInput } from "@/components/finance/fields";
import { ProductImage } from "@/components/purchasing/product-image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseQuantity } from "@/lib/finance/items";
import { formatVND } from "@/lib/format";
import type { DraftItem } from "@/lib/purchasing/draft";
import { cleanUrl } from "@/lib/purchasing/forms";
import { lineAmount } from "@/lib/purchasing/types";
import { cn } from "@/lib/utils";

/** What came of reading the product page. */
export type LinkState = "reading" | "read" | "failed";

function linkNote(state: LinkState | undefined, item: DraftItem) {
  if (state === "reading") return "Đang đọc trang sản phẩm...";
  if (state === "failed") {
    return "Chưa đọc được link. Kiểm tra mạng, hoặc điền tay.";
  }
  if (state === "read" && item.unit_price === null) {
    return "Không lấy được giá từ trang này. Mở link để xem rồi điền giá.";
  }
  return null;
}

/** One thing to buy. */
export function ItemCard({
  item,
  index,
  link,
  onChange,
  onLink,
  onRemove,
}: {
  item: DraftItem;
  index: number;
  link?: LinkState;
  onChange: (patch: Partial<DraftItem>) => void;
  /** The address was typed or pasted: read its page. */
  onLink: () => void;
  onRemove: () => void;
}) {
  const id = `item-${item.key}`;
  const label = item.name || `món ${index + 1}`;
  const url = cleanUrl(item.url);
  const note = url ? linkNote(link, item) : null;
  const quantity = parseQuantity(item.quantity);
  const amount =
    quantity === null
      ? null
      : lineAmount({ quantity, unit_price: item.unit_price });

  return (
    <li className="space-y-3 rounded-xl border p-3">
      <div className="flex items-end gap-3">
        <ProductImage
          src={url ? item.image_url : null}
          className="size-14 pointer-coarse:size-16"
        />
        <Labelled
          id={`${id}-name`}
          label={`Món ${index + 1}`}
          className="flex-1"
        >
          <Input
            id={`${id}-name`}
            data-item={item.key}
            autoComplete="off"
            maxLength={200}
            placeholder="Tên hàng"
            value={item.name}
            onChange={(event) => onChange({ name: event.target.value })}
          />
        </Labelled>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="-mr-1 -ml-2"
          aria-label={`Bỏ ${label}`}
          onClick={onRemove}
        >
          <Trash2 aria-hidden />
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[6rem_7rem_1fr_8rem]">
        <Labelled id={`${id}-quantity`} label="Số lượng">
          <Input
            id={`${id}-quantity`}
            inputMode="decimal"
            autoComplete="off"
            className="text-right tabular-nums"
            aria-invalid={quantity === null}
            value={item.quantity}
            onChange={(event) => onChange({ quantity: event.target.value })}
          />
        </Labelled>
        <Labelled id={`${id}-unit`} label="Đơn vị">
          <Input
            id={`${id}-unit`}
            autoComplete="off"
            maxLength={20}
            placeholder="cái"
            value={item.unit}
            onChange={(event) => onChange({ unit: event.target.value })}
          />
        </Labelled>
        <Labelled id={`${id}-price`} label="Đơn giá">
          <MoneyInput
            id={`${id}-price`}
            name={`${id}-price`}
            placeholder="Chưa biết"
            value={item.unit_price}
            onValueChange={(unit_price) => onChange({ unit_price })}
          />
        </Labelled>
        <div className="min-w-0 space-y-1.5 text-right">
          <p className="text-xs leading-none text-muted-foreground">
            Thành tiền
          </p>
          <p className="flex h-9 items-center justify-end font-medium tabular-nums pointer-coarse:h-11">
            {amount === null ? "–" : formatVND(amount)}
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Labelled id={`${id}-url`} label="Link sản phẩm">
          <div className="flex gap-1">
            <Input
              id={`${id}-url`}
              type="url"
              autoComplete="off"
              placeholder="https://"
              aria-invalid={Boolean(item.url.trim()) && !url}
              value={item.url}
              onChange={(event) => onChange({ url: event.target.value })}
              onBlur={onLink}
            />
            {url ? (
              <Button asChild variant="ghost" size="icon">
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Mở link của ${label}`}
                >
                  <ExternalLink aria-hidden />
                </a>
              </Button>
            ) : null}
          </div>
        </Labelled>
        <Labelled id={`${id}-note`} label="Ghi chú">
          <Input
            id={`${id}-note`}
            autoComplete="off"
            maxLength={300}
            placeholder="Màu, cỡ, dùng ở đâu"
            value={item.note}
            onChange={(event) => onChange({ note: event.target.value })}
          />
        </Labelled>
      </div>
      {note ? (
        <p
          role="status"
          className="flex items-center gap-1.5 text-xs text-muted-foreground"
        >
          {link === "reading" ? (
            <Loader2 aria-hidden className="size-3.5 animate-spin" />
          ) : null}
          {note}
        </p>
      ) : null}
    </li>
  );
}

function Labelled({
  id,
  label,
  className,
  children,
}: {
  id: string;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      <Label
        htmlFor={id}
        className="text-xs leading-none font-normal text-muted-foreground"
      >
        {label}
      </Label>
      {children}
    </div>
  );
}
