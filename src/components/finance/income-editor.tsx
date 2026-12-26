"use client";

import {
  IncomeForm,
  type IncomeDefaults,
} from "@/components/finance/income-form";
import {
  RecordEditor,
  type EditorProps,
} from "@/components/finance/record-editor";
import { incomeFieldsFromDraft } from "@/lib/finance/drafts";
import { incomeFieldsFromScan } from "@/lib/finance/scan";
import type { KnownItem } from "@/lib/finance/sales";
import type { FinanceCatalogs } from "@/lib/finance/types";
import type { SaleDocument, SaleStock } from "@/lib/inventory/sales";

/**
 * The catalogues, what is known to sell at which price (FR-F25), and the stock that sold
 * goods leave (FR-I15).
 */
export type IncomeCatalogs = FinanceCatalogs & {
  known: KnownItem[];
  stock?: SaleStock | null;
  /** The goods issue of the income that is edited. */
  saleDocument?: SaleDocument;
};

/** Creates or edits an income (FR-F03, FR-F06). */
export function IncomeEditor({
  catalogs: { known, stock, saleDocument, ...catalogs },
  ...props
}: EditorProps<IncomeCatalogs, IncomeDefaults>) {
  const { id, number } = props.defaults;
  return (
    <RecordEditor
      {...props}
      kind="income"
      fieldsFromScan={incomeFieldsFromScan}
      fieldsFromDraft={incomeFieldsFromDraft}
      wide
      title={id ? `Sửa khoản thu ${number ?? ""}`.trim() : "Ghi khoản thu"}
      description={
        id
          ? "Số phiếu giữ nguyên. Tổng thu và số dư quỹ được tính lại khi lưu."
          : "Tiền phòng, nhà hàng, bán lúa, bán cá, bán tôm..."
      }
    >
      {({ key, ...form }) => (
        <IncomeForm
          key={key}
          catalogs={catalogs}
          known={known}
          stock={stock}
          saleDocument={saleDocument}
          {...form}
        />
      )}
    </RecordEditor>
  );
}
