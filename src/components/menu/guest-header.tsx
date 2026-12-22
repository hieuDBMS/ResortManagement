"use client";

import { Globe, Sparkles } from "lucide-react";

import { useGuest } from "@/components/menu/guest-parts";
import { Brand, RESORT_NAME } from "@/components/manager/brand";
import { BrandBackdrop } from "@/components/manager/brand-scene";
import { FestiveBackdrop } from "@/festive/components/festive-parts";
import { useFestive } from "@/festive/core/store";
import {
  CURRENCIES,
  type CurrencyCode,
  type ExchangeRates,
} from "@/lib/exchange/rates";
import { festiveGreeting, fill } from "@/lib/menu/i18n";
import { LANGUAGES, type LanguageCode } from "@/lib/menu/languages";
import type { GuestPlace } from "@/lib/menu/types";

const SELECT =
  "h-10 min-w-0 rounded-full border border-border bg-background/90 pr-8 pl-3 text-sm font-medium text-foreground shadow-sm pointer-coarse:h-11";

/**
 * The top of the guest's menu: the resort, the table or room, and the guest's
 * language and money. On a holiday it wears the theme's picture and greets the guest
 * in their language (FR-Q10, FR-M07).
 */
export function GuestHeader({
  place,
  rates,
  onLanguage,
  onCurrency,
}: {
  place: GuestPlace;
  rates: ExchangeRates | null;
  onLanguage: (code: LanguageCode) => void;
  onCurrency: (code: CurrencyCode | null) => void;
}) {
  const { strings, language, currency } = useGuest();
  const { themeId } = useFestive();
  const greeting = festiveGreeting(strings, themeId);
  const offered = CURRENCIES.filter(({ code }) =>
    rates?.rates.some((rate) => rate.code === code),
  );

  return (
    <header className="relative isolate overflow-hidden">
      <BrandBackdrop />
      <FestiveBackdrop />
      <div
        data-festive-surface="scene"
        className="mx-auto flex min-h-64 w-full max-w-5xl flex-col gap-6 px-4 pt-4 pb-28 sm:min-h-72 sm:pb-36"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Brand compact />
          <div className="flex min-w-0 flex-wrap justify-end gap-2">
            <label className="relative flex items-center">
              <span className="sr-only">{strings.language}</span>
              <Globe
                aria-hidden
                className="pointer-events-none absolute left-3 size-4 text-muted-foreground"
              />
              <select
                value={language}
                onChange={(event) =>
                  onLanguage(event.target.value as LanguageCode)
                }
                className={`${SELECT} pl-8`}
              >
                {LANGUAGES.map(({ code, name }) => (
                  <option key={code} value={code} lang={code}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center">
              <span className="sr-only">{strings.currency}</span>
              <select
                value={currency ?? ""}
                onChange={(event) =>
                  onCurrency(
                    event.target.value
                      ? (event.target.value as CurrencyCode)
                      : null,
                  )
                }
                className={SELECT}
              >
                <option value="">{strings.dongOnly}</option>
                {offered.map(({ code }) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
        <div className="animate-rise space-y-2 motion-reduce:animate-none">
          {greeting ? (
            <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <Sparkles className="size-4" aria-hidden />
              {greeting}
            </p>
          ) : (
            <p className="text-xs font-semibold tracking-[0.2em] text-brand-clay uppercase">
              {strings.welcome}
            </p>
          )}
          <h1 className="font-display text-3xl font-semibold tracking-tight text-balance sm:text-5xl">
            {RESORT_NAME.replace(/ (?=\S+$)/, "\u00a0")}
          </h1>
          <p className="inline-flex rounded-full bg-primary px-3 py-1 text-sm font-semibold text-primary-foreground">
            {fill(strings[place.kind], { label: place.label })}
          </p>
        </div>
      </div>
    </header>
  );
}
