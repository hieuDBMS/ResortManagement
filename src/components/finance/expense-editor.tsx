"use client";

import { useBook } from "@/components/finance/book";
import {
  ExpenseForm,
  type ExpenseDefaults,
} from "@/components/finance/expense-form";
import {
  RecordEditor,
  type EditorProps,
} from "@/components/finance/record-editor";
import { BOOKS } from "@/lib/finance/books";
import { expenseFieldsFromDraft } from "@/lib/finance/drafts";
import { expenseFieldsFromScan } from "@/lib/finance/scan";
import type { FinanceCatalogs } from "@/lib/finance/types";

/** Creates or edits an expense (FR-E02, FR-E05). */
export function ExpenseEditor({
  catalogs,
  ...props
}: EditorProps<FinanceCatalogs, ExpenseDefaults>) {
  const name = BOOKS[useBook()].expenses.title.toLowerCase();
  return (
    <RecordEditor
      {...props}
      kind="expense"
      fieldsFromScan={expenseFieldsFromScan}
      fieldsFromDraft={expenseFieldsFromDraft}
      wide
      title={`${props.defaults.id ? "Sửa" : "Tạo"} ${name}`}
    >
      {({ key, ...form }) => (
        <ExpenseForm key={key} catalogs={catalogs} {...form} />
      )}
    </RecordEditor>
  );
}
