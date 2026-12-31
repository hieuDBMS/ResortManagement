"use client";

import { ChevronDown, Globe, Sparkles } from "lucide-react";
import type { ReactNode } from "react";

import { PlaceChip, useGuest } from "@/components/menu/guest-parts";
import { Brand, RESORT_NAME } from "@/components/manager/brand";
import { BrandBackdrop } from "@/components/manager/brand-scene";
import { FestiveBackdrop } from "@/festive/components/festive-parts";
import { useFestive } from "@/festive/core/store";
import {
  CURRENCIES,
  type CurrencyCode,
  type ExchangeRates,
} from "@/lib/exchange/rates";
import { festiveGreeting } from "@/lib/menu/i18n";
import { LANGUAGES, type LanguageCode } from "@/lib/menu/languages";
import type { GuestPlace } from "@/lib/menu/types";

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
  const languageName =
    LANGUAGES.find(({ code }) => code === language)?.name ?? language;
  const offered = CURRENCIES.filter(({ code }) =>
    rates?.rates.some((rate) => rate.code === code),
  );

  return (
    <header className="relative isolate overflow-hidden">
      {/* Beside the name on a phone on its side, where there is no room under it. */}
      <BrandBackdrop sceneClassName="max-w-4xl short:mr-4 short:max-w-104" />
      <FestiveBackdrop />
      <div
        data-festive-surface="scene"
        // A phone on its side is as wide as a tablet and low: the dishes matter more there.
        className="mx-auto flex min-h-65 w-full max-w-5xl flex-col gap-5 px-4 pt-4 pb-20 sm:min-h-89 sm:gap-6 sm:pb-40 short:min-h-58 short:gap-3 short:pb-14"
      >
        {/* One row even at 320 px: a phone shows the language's code, a wider screen its name. */}
        <div className="flex items-center justify-between gap-2">
          <Brand compact />
          <div className="flex shrink-0 gap-2">
            <PillSelect
              label={strings.language}
              value={language}
              onChange={(value) => onLanguage(value as LanguageCode)}
              face={
                <>
                  <Globe aria-hidden className="size-4 text-muted-foreground" />
                  <span className="uppercase sm:hidden">{language}</span>
                  <span className="hidden sm:inline">{languageName}</span>
                </>
              }
            >
              {LANGUAGES.map(({ code, name }) => (
                <option key={code} value={code} lang={code}>
                  {name}
                </option>
              ))}
            </PillSelect>
            <PillSelect
              label={strings.currency}
              value={currency ?? ""}
              onChange={(value) =>
                onCurrency(value ? (value as CurrencyCode) : null)
              }
              face={<span>{currency ?? "VND"}</span>}
            >
              <option value="">{strings.dongOnly}</option>
              {offered.map(({ code }) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </PillSelect>
          </div>
        </div>
        <div className="animate-rise space-y-2 motion-reduce:animate-none">
          {greeting ? (
            <p className="flex h-5 items-center gap-1.5 text-sm font-semibold text-foreground">
              <Sparkles className="size-4" aria-hidden />
              {greeting}
            </p>
          ) : (
            <p className="h-5 text-xs leading-5 font-semibold tracking-[0.2em] text-brand-clay uppercase">
              {strings.welcome}
            </p>
          )}
          <h1 className="font-display text-3xl font-semibold tracking-tight text-balance sm:text-5xl short:text-4xl">
            {RESORT_NAME.replace(/ (?=\S+$)/, "\u00a0")}
          </h1>
          <PlaceChip place={place} className="shadow-sm" />
        </div>
      </div>
    </header>
  );
}

/**
 * A round button that shows a short face and opens the phone's own picker: the
 * native select lies over it, invisible, so it works with any screen reader.
 */
function PillSelect({
  label,
  value,
  onChange,
  face,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  face: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="relative inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-background/85 pr-2.5 pl-3 text-sm font-semibold text-foreground shadow-sm focus-within:ring-2 focus-within:ring-ring pointer-coarse:h-11">
      {face}
      <ChevronDown aria-hidden className="size-4 text-muted-foreground" />
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="absolute inset-0 size-full cursor-pointer appearance-none rounded-full opacity-0"
      >
        {children}
      </select>
    </label>
  );
}
