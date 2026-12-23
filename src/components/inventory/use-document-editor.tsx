"use client";

import { useState } from "react";

import { EditorPart } from "@/components/finance/editor-part";
import type {
  DocumentCatalogs,
  DocumentDefaults,
} from "@/components/inventory/document-editor";
import { usePart } from "@/components/manager/use-part";

const loadDocumentEditor = () =>
  import("@/components/inventory/document-editor").then(
    (m) => m.DocumentEditor,
  );

/**
 * Opens the form of a stock document from any inventory screen. Render
 * `editor` in the screen, and call `open` with what is already known.
 */
export function useDocumentEditor(
  catalogs: DocumentCatalogs,
  canEdit: boolean,
  onDone: (message?: string) => void,
) {
  const part = usePart(loadDocumentEditor, canEdit);
  const [defaults, setDefaults] = useState<DocumentDefaults | null>(null);

  return {
    /** Starts loading the form, e.g. when the button is pointed at. */
    load: part.load,
    open: (next: DocumentDefaults) => {
      part.load();
      setDefaults(next);
    },
    /** The same while a screen renders, when nothing may load yet (useNewParam). */
    show: setDefaults,
    editor: defaults ? (
      <EditorPart
        editor={part}
        wide
        catalogs={catalogs}
        defaults={defaults}
        onClose={() => setDefaults(null)}
        onDone={(message) => {
          setDefaults(null);
          onDone(message);
        }}
      />
    ) : null,
  };
}
