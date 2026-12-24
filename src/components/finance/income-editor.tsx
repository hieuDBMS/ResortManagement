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

/** The catalogues, and what is known to sell at which price (FR-F25). */
export type IncomeCatalogs = FinanceCatalogs & { known: KnownItem[] };

/** Creates or edits an income (FR-F03, FR-F06). */
export function IncomeEditor({
  catalogs: { known, ...catalogs },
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
        <IncomeForm key={key} catalogs={catalogs} known={known} {...form} />
      )}
    </RecordEditor>
  );
}
