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
import type { FinanceCatalogs } from "@/lib/finance/types";

/** Creates or edits an income (FR-F03, FR-F06). */
export function IncomeEditor({
  catalogs,
  ...props
}: EditorProps<FinanceCatalogs, IncomeDefaults>) {
  return (
    <RecordEditor
      {...props}
      kind="income"
      fieldsFromScan={incomeFieldsFromScan}
      fieldsFromDraft={incomeFieldsFromDraft}
      title={props.defaults.id ? "Sửa khoản thu" : "Ghi khoản thu"}
      description="Tiền phòng, nhà hàng, spa, tour, sự kiện..."
    >
      {({ key, ...form }) => (
        <IncomeForm key={key} catalogs={catalogs} {...form} />
      )}
    </RecordEditor>
  );
}
