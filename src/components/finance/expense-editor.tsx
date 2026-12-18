"use client";

import {
  ExpenseForm,
  type ExpenseDefaults,
} from "@/components/finance/expense-form";
import {
  RecordEditor,
  type EditorProps,
} from "@/components/finance/record-editor";
import { expenseFieldsFromDraft } from "@/lib/finance/drafts";
import { expenseFieldsFromScan } from "@/lib/finance/scan";
import type { FinanceCatalogs } from "@/lib/finance/types";

/** Creates or edits an expense (FR-E02, FR-E05). */
export function ExpenseEditor({
  catalogs,
  ...props
}: EditorProps<FinanceCatalogs, ExpenseDefaults>) {
  return (
    <RecordEditor
      {...props}
      kind="expense"
      fieldsFromScan={expenseFieldsFromScan}
      fieldsFromDraft={expenseFieldsFromDraft}
      wide
      title={props.defaults.id ? "Sửa khoản chi" : "Tạo khoản chi"}
    >
      {({ key, ...form }) => (
        <ExpenseForm key={key} catalogs={catalogs} {...form} />
      )}
    </RecordEditor>
  );
}
