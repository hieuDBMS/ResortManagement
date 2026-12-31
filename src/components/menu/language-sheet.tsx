"use client";

import { Check, Globe } from "lucide-react";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { MENU_STRINGS } from "@/lib/menu/i18n";
import { LANGUAGES, type LanguageCode } from "@/lib/menu/languages";
import { cn } from "@/lib/utils";

/**
 * The first thing a guest sees after scanning a QR code (FR-Q04): every language of
 * the menu, each in its own words and in English, the phone's own first. One tap
 * opens the menu in it. Closed without a choice, the phone's language stays.
 */
export function LanguageSheet({
  guessed,
  onChoose,
}: {
  guessed: LanguageCode;
  onChoose: (code: LanguageCode) => void;
}) {
  const strings = MENU_STRINGS[guessed];
  const ordered = [
    ...LANGUAGES.filter(({ code }) => code === guessed),
    ...LANGUAGES.filter(({ code }) => code !== guessed),
  ];
  return (
    <Sheet open onOpenChange={(open) => !open && onChoose(guessed)}>
      <SheetContent
        side="bottom"
        data-testid="language-sheet"
        closeLabel={strings.close}
        className="mx-auto max-h-[88dvh] gap-0 overflow-hidden rounded-t-2xl sm:max-w-lg"
      >
        <div className="space-y-1 border-b p-4 pr-12">
          <SheetTitle className="flex items-center gap-2 font-display text-xl font-semibold">
            <Globe className="size-5 shrink-0" aria-hidden />
            <span lang={guessed}>{strings.chooseLanguage}</span>
          </SheetTitle>
          {guessed !== "en" ? (
            <p lang="en" className="text-sm text-muted-foreground">
              {MENU_STRINGS.en.chooseLanguage}
            </p>
          ) : null}
          <SheetDescription lang={guessed} className="text-sm">
            {strings.languageHint}
          </SheetDescription>
        </div>
        <ul className="grid min-h-0 flex-1 grid-cols-2 gap-2 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {ordered.map(({ code, name, english }) => {
            const current = code === guessed;
            return (
              <li key={code} className={cn(current && "col-span-2")}>
                <button
                  type="button"
                  lang={code}
                  onClick={() => onChoose(code)}
                  className={cn(
                    "flex min-h-14 w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors active:scale-[0.98]",
                    current
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-background hover:bg-accent",
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block leading-tight font-medium text-pretty">
                      {name}
                    </span>
                    {english !== name ? (
                      <span
                        lang="en"
                        className={cn(
                          "mt-0.5 block text-xs",
                          current
                            ? "text-primary-foreground/80"
                            : "text-muted-foreground",
                        )}
                      >
                        {english}
                      </span>
                    ) : null}
                  </span>
                  {current ? (
                    <Check className="size-5 shrink-0" aria-hidden />
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </SheetContent>
    </Sheet>
  );
}
