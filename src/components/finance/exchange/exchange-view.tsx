"use client";

import { useState } from "react";

import { useLiveRates } from "@/components/finance/exchange/use-live-rates";
import {
  Field,
  MoneyInput,
  NativeSelect,
  PriceInput,
} from "@/components/finance/fields";
import { DataTable, type Column } from "@/components/manager/data-table";
import { StatusBadge } from "@/components/manager/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  CURRENCIES,
  fromVND,
  priceOf,
  toVND,
  type CurrencyCode,
  type ExchangeRates,
  type Rate,
  type RateKind,
} from "@/lib/exchange/rates";
import { formatDateTime, formatUnitPrice } from "@/lib/format";

const nameOf = (code: CurrencyCode) =>
  CURRENCIES.find((currency) => currency.code === code)!.name;

const KINDS: Array<{ value: RateKind; label: string; price: string }> = [
  { value: "cash", label: "Khách trả tiền mặt", price: "Giá mua tiền mặt" },
  {
    value: "transfer",
    label: "Khách chuyển khoản",
    price: "Giá mua chuyển khoản",
  },
  { value: "sell", label: "Resort mua ngoại tệ", price: "Giá bán ra" },
];

/** In a span, so that the label and the price share a line on a phone. */
const price = (value: number | null) => (
  <span>{value === null ? "–" : formatUnitPrice(value)}</span>
);

const CODE_COLUMN: Column<Rate> = {
  key: "code",
  header: "Ngoại tệ",
  phone: "title",
  cell: (rate) => (
    <>
      <span className="font-medium">{rate.code}</span>{" "}
      <span className="text-muted-foreground">{nameOf(rate.code)}</span>
    </>
  ),
};

const BANK_COLUMNS: Column<Rate>[] = [
  CODE_COLUMN,
  {
    key: "cash",
    header: "Mua tiền mặt",
    align: "right",
    cell: (rate) => price(rate.cash),
  },
  {
    key: "transfer",
    header: "Mua chuyển khoản",
    align: "right",
    cell: (rate) => price(rate.transfer),
  },
  {
    key: "sell",
    header: "Bán ra",
    align: "right",
    cell: (rate) => price(rate.sell),
  },
];

const REFERENCE_COLUMNS: Column<Rate>[] = [
  CODE_COLUMN,
  {
    key: "transfer",
    header: "Tỷ giá tham khảo",
    align: "right",
    phone: "value",
    cell: (rate) => price(rate.transfer),
  },
];

/** Converter and price list (FR-F21). Nothing here is saved. */
export function ExchangeView({ initial }: { initial: ExchangeRates }) {
  const { rates, old } = useLiveRates(initial);
  const fromBank = rates.source === "vietcombank";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
        {old ? (
          <StatusBadge label="Tỷ giá có thể đã cũ" tone="warning" />
        ) : fromBank ? (
          <StatusBadge label="Đang tự cập nhật" tone="good" />
        ) : (
          <StatusBadge label="Nguồn dự phòng" tone="warning" />
        )}
        <span>
          {fromBank ? (
            "Vietcombank"
          ) : (
            // The free service asks for this link.
            <a
              href="https://www.exchangerate-api.com"
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-4"
            >
              Rates By Exchange Rate API
            </a>
          )}
          {" · "}
          {formatDateTime(rates.quotedAt)}
        </span>
      </div>

      <Converter rates={rates} />

      <DataTable
        columns={fromBank ? BANK_COLUMNS : REFERENCE_COLUMNS}
        rows={rates.rates}
        rowKey={(rate) => rate.code}
      />
      <p className="text-xs text-muted-foreground">
        Giá cho 1 đơn vị ngoại tệ, để tham khảo. Giá thực tế do ngân hàng quyết
        định khi giao dịch.
      </p>
    </div>
  );
}

function Converter({ rates }: { rates: ExchangeRates }) {
  const [code, setCode] = useState<CurrencyCode>("USD");
  const [kind, setKind] = useState<RateKind>("cash");
  // Only what was typed is kept; the other amount follows the latest rate.
  const [typed, setTyped] = useState<{
    in: "foreign" | "vnd";
    amount: number | null;
  }>({ in: "foreign", amount: 100 });

  const fromBank = rates.source === "vietcombank";
  const rate = rates.rates.find((r) => r.code === code);
  const unit = rate ? priceOf(rate, kind) : null;
  const priceName = !fromBank
    ? "Tỷ giá tham khảo"
    : KINDS.find((k) => k.value === (unit?.exact ? kind : "transfer"))!.price;
  const { amount } = typed;
  const foreign =
    typed.in === "foreign"
      ? amount
      : amount === null || !unit
        ? null
        : fromVND(amount, unit.price, code);
  const vnd =
    typed.in === "vnd"
      ? amount
      : amount === null || !unit
        ? null
        : toVND(amount, unit.price);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Quy đổi</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <Field id="currency" label="Ngoại tệ">
            <NativeSelect
              id="currency"
              value={code}
              onChange={(event) => setCode(event.target.value as CurrencyCode)}
              options={CURRENCIES.map((c) => ({
                value: c.code,
                label: `${c.code} · ${c.name}`,
              }))}
            />
          </Field>
          {fromBank ? (
            <Field id="rate-kind" label="Trường hợp">
              <NativeSelect
                id="rate-kind"
                value={kind}
                onChange={(event) => setKind(event.target.value as RateKind)}
                options={KINDS}
              />
            </Field>
          ) : null}
          <Field id="foreign" label={`Số tiền ${code}`}>
            <PriceInput
              id="foreign"
              unit={code}
              maxLength={15}
              value={foreign}
              onValueChange={(next) =>
                setTyped({ in: "foreign", amount: next })
              }
            />
          </Field>
          <Field id="vnd" label="Số tiền Việt Nam">
            <MoneyInput
              id="vnd"
              name="vnd"
              maxLength={19}
              value={vnd}
              onValueChange={(next) => setTyped({ in: "vnd", amount: next })}
            />
          </Field>
        </div>
        <p className="text-sm text-muted-foreground tabular-nums">
          {unit
            ? `${priceName}: 1 ${code} = ${formatUnitPrice(unit.price)}.`
            : `Chưa có tỷ giá cho ${code}.`}
          {unit && fromBank && !unit.exact
            ? ` Vietcombank không mua tiền mặt hoặc không bán ${code}, nên đang dùng giá mua chuyển khoản.`
            : null}
          {!fromBank
            ? " Vietcombank chưa trả lời: đây là tỷ giá trung bình trong ngày, không phải giá mua bán."
            : null}
        </p>
      </CardContent>
    </Card>
  );
}
