import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { Suspense } from "react";

import { RESORT_NAME } from "@/components/manager/brand";
import { GuestMenu } from "@/components/menu/guest-menu";
import { Skeleton } from "@/components/manager/skeletons";
import { getExchangeRates } from "@/lib/exchange/data";
import { MENU_STRINGS } from "@/lib/menu/i18n";
import { getGuestMenu, getGuestPlace } from "@/lib/menu/data";
import { CURRENCIES, type CurrencyCode } from "@/lib/exchange/rates";
import {
  CURRENCY_COOKIE,
  LANGUAGE_COOKIE,
  NO_CURRENCY,
  guessCurrency,
  isLanguage,
  pickLanguage,
} from "@/lib/menu/languages";

export const metadata: Metadata = {
  title: `Menu · ${RESORT_NAME}`,
  description: `Order from your table or room at ${RESORT_NAME}.`,
  // A QR code's page is for the guest at that table, not for search engines.
  robots: { index: false, follow: false },
};

/**
 * Guests pinch to look at a picture closer. The keyboard makes the page lower instead of
 * lying over it, so the button of a sheet stays in sight while a guest types.
 */
export const viewport: Viewport = {
  maximumScale: 5,
  interactiveWidget: "resizes-content",
};

/**
 * The menu a guest opens with the QR code of a table or room (FR-Q01). Not behind
 * the sign-in, and skipped by the proxy: no session is read (ADR 0021).
 */
export default function GuestMenuPage({ params }: PageProps<"/m/[token]">) {
  return (
    <Suspense fallback={<GuestMenuSkeleton />}>
      <GuestMenuContent params={params} />
    </Suspense>
  );
}

/** QR codes are 32 letters and digits; anything else is not one of ours. */
const TOKEN = /^[0-9a-f]{32}$/;

async function GuestMenuContent({
  params,
}: {
  params: PageProps<"/m/[token]">["params"];
}) {
  const { token } = await params;
  const preferred = ((await headers()).get("accept-language") ?? "")
    .split(",")
    .map((part) => part.split(";")[0].trim())
    .filter(Boolean);
  // What the guest picked before wins over the browser's guess.
  const jar = await cookies();
  const chosenLanguage = jar.get(LANGUAGE_COOKIE)?.value;
  const chosenCurrency = jar.get(CURRENCY_COOKIE)?.value;
  const language = isLanguage(chosenLanguage)
    ? chosenLanguage
    : pickLanguage(preferred);
  const currency: CurrencyCode | null =
    chosenCurrency === NO_CURRENCY
      ? null
      : (CURRENCIES.find(({ code }) => code === chosenCurrency)?.code ??
        guessCurrency(preferred, language));
  const strings = MENU_STRINGS[language];

  if (!TOKEN.test(token)) return <GuestMessage text={strings.unknownPlace} />;
  const [place, menu, rates] = await Promise.all([
    getGuestPlace(token),
    getGuestMenu(),
    getExchangeRates(),
  ]);
  if (place.error !== null || menu.error !== null) {
    return <GuestMessage text={strings.error_other} retry />;
  }
  if (!place.data) return <GuestMessage text={strings.unknownPlace} />;
  return (
    <GuestMenu
      token={token}
      place={place.data}
      menu={menu.data}
      rates={rates}
      initialLanguage={language}
      initialCurrency={currency}
      languageChosen={isLanguage(chosenLanguage)}
    />
  );
}

function GuestMessage({
  text,
  retry = false,
}: {
  text: string;
  retry?: boolean;
}) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="font-display text-2xl font-semibold">{RESORT_NAME}</p>
      <p role="alert" className="max-w-sm text-balance text-muted-foreground">
        {text}
      </p>
      {retry ? (
        // A plain link: it works before any JavaScript.
        <a
          href=""
          className="inline-flex min-h-11 items-center rounded-full border px-5 font-medium"
        >
          ↻
        </a>
      ) : null}
    </main>
  );
}

/**
 * The size of the header (its `min-h-…` in guest-header.tsx), the
 * sheet that rises over it, the search field, the category row and the first dish
 * rows, so nothing moves when they come (NFR-13).
 */
function GuestMenuSkeleton() {
  return (
    <div aria-busy className="flex flex-1 flex-col">
      <div className="min-h-65 bg-secondary/40 sm:min-h-89 short:min-h-58" />
      <div className="relative -mt-6 flex-1 rounded-t-[1.75rem] bg-background">
        <div className="mx-auto w-full max-w-5xl px-4 pt-5">
          <Skeleton className="h-12 w-full rounded-full" />
          <div className="-mx-4 mt-2 flex gap-1.5 overflow-hidden px-4 py-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton
                key={i}
                className="h-10 w-20 shrink-0 rounded-full pointer-coarse:h-11"
              />
            ))}
          </div>
          <Skeleton className="mt-8 mb-3 h-7 w-32" />
          <div className="rounded-3xl bg-card ring-1 ring-border/70 md:grid md:grid-cols-2">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="flex items-end gap-3 border-t border-border/70 px-4 py-4 first:border-t-0 md:[&:nth-child(2)]:border-t-0"
              >
                <div className="flex-1 space-y-3 py-0.5">
                  <Skeleton className="h-4 w-4/5" />
                  <Skeleton className="h-5 w-24" />
                </div>
                <Skeleton className="size-9 shrink-0 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
