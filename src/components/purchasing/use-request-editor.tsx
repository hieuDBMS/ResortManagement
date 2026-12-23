"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { EditorPart } from "@/components/finance/editor-part";
import { usePart } from "@/components/manager/use-part";
import type {
  RequestCatalogs,
  RequestDefaults,
} from "@/components/purchasing/request-editor";

const loadRequestEditor = () =>
  import("@/components/purchasing/request-editor").then((m) => m.RequestEditor);

/**
 * Opens the form of a purchase request. Render `editor` in the screen. A new
 * request opens afterwards, where its link can be sent to the manager.
 */
export function useRequestEditor(
  catalogs: RequestCatalogs,
  onDone: (message?: string) => void,
) {
  const router = useRouter();
  const part = usePart(loadRequestEditor);
  const [defaults, setDefaults] = useState<RequestDefaults | null>(null);

  return {
    /** Starts loading the form, e.g. when the button is pointed at. */
    load: part.load,
    open: (next: RequestDefaults = {}) => {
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
        defaults={{
          ...defaults,
          onSaved: defaults.request
            ? undefined
            : (id: string) => router.push(`/purchasing/${id}`),
        }}
        onClose={() => setDefaults(null)}
        onDone={(message) => {
          setDefaults(null);
          onDone(message);
        }}
      />
    ) : null,
  };
}
