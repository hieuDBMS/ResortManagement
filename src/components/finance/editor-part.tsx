"use client";

import { useState } from "react";

import {
  RecordSheetLoading,
  SheetAlreadyOpen,
} from "@/components/finance/record-sheet";
import type { usePart } from "@/components/manager/use-part";

/**
 * An open editor whose code may still be on its way (usePart). When it arrives
 * the form takes the place of the waiting sheet without sliding in again.
 */
export function EditorPart<Props extends { onClose: () => void }>({
  editor: { Part, failed, load },
  wide,
  ...props
}: Props & {
  editor: ReturnType<typeof usePart<Props>>;
  wide?: boolean;
}) {
  const [waited] = useState(Part === null);
  if (!Part) {
    return (
      <RecordSheetLoading
        wide={wide}
        failed={failed}
        onRetry={load}
        onClose={props.onClose}
      />
    );
  }
  return (
    <SheetAlreadyOpen value={waited}>
      <Part {...(props as unknown as Props)} />
    </SheetAlreadyOpen>
  );
}
