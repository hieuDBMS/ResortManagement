"use client";

import { Languages, Loader2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { TRANSLATED, type LanguageCode } from "@/lib/menu/languages";
import type { MenuText } from "@/lib/menu/types";

export type TextsByLanguage = {
  name: MenuText;
  description: MenuText;
};

/**
 * The translations of a name (and a description) into every language of the menu
 * (FR-Q04). Empty ones are filled by Gemini when the form is saved; "Dịch tự động"
 * fills them now, so they can be read and changed first.
 */
export function TranslationFields({
  texts,
  onChange,
  withDescription,
  onTranslate,
}: {
  texts: TextsByLanguage;
  onChange: (texts: TextsByLanguage) => void;
  withDescription: boolean;
  /** Asks for every translation again, from the Vietnamese. */
  onTranslate: () => Promise<string | undefined>;
}) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string>();
  const done = TRANSLATED.filter(({ code }) => texts.name[code]).length;

  const set = (
    field: keyof TextsByLanguage,
    code: LanguageCode,
    value: string,
  ) => onChange({ ...texts, [field]: { ...texts[field], [code]: value } });

  return (
    <details className="group rounded-lg border">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-3 text-sm font-medium">
        <span className="flex items-center gap-2">
          <Languages className="size-4" aria-hidden />
          Bản dịch cho khách
        </span>
        <span className="text-xs font-normal text-muted-foreground">
          {done}/{TRANSLATED.length} ngôn ngữ
        </span>
      </summary>
      <div className="space-y-3 border-t p-3">
        <p className="text-xs text-muted-foreground">
          Ô để trống được dịch tự động khi lưu. Sửa tên tiếng Việt thì bấm “Dịch
          lại tất cả”.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setNote(await onTranslate().catch(() => "Chưa dịch được."));
              setBusy(false);
            }}
          >
            {busy ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : (
              <Languages aria-hidden />
            )}
            {busy ? "Đang dịch..." : "Dịch lại tất cả"}
          </Button>
          {note ? (
            <span role="status" className="text-xs text-muted-foreground">
              {note}
            </span>
          ) : null}
        </div>
        {TRANSLATED.map(({ code, vi, name }) => (
          <fieldset key={code} className="space-y-1.5">
            <legend className="text-xs font-medium text-muted-foreground">
              {vi} · {name}
            </legend>
            <Input
              name={`name_${code}`}
              lang={code}
              aria-label={`Tên, ${vi}`}
              maxLength={120}
              value={texts.name[code] ?? ""}
              onChange={(event) => set("name", code, event.target.value)}
            />
            {withDescription ? (
              <Textarea
                name={`description_${code}`}
                lang={code}
                aria-label={`Mô tả, ${vi}`}
                rows={2}
                maxLength={600}
                value={texts.description[code] ?? ""}
                onChange={(event) =>
                  set("description", code, event.target.value)
                }
              />
            ) : null}
          </fieldset>
        ))}
      </div>
    </details>
  );
}
