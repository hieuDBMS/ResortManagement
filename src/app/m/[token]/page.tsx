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

/** Guests pinch to look at a picture closer. */
export const viewport: Viewport = { maximumScale: 5 };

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

/** The size of the header and the first dishes, so nothing moves when they come. */
function GuestMenuSkeleton() {
  return (
    <div aria-busy className="flex flex-1 flex-col">
      <div className="min-h-64 bg-secondary/40 sm:min-h-72" />
      <div className="mx-auto w-full max-w-5xl px-4">
        <div className="mt-4 flex gap-2 border-b py-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-10 w-24 rounded-full" />
          ))}
        </div>
        <Skeleton className="mt-6 mb-3 h-8 w-40" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="aspect-[4/5] rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}
