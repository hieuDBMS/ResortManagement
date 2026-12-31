import type { Metadata, Viewport } from "next";
import { Suspense } from "react";

import { AskHost } from "@/components/manager/ask";
import { WeighScreen, WeighSkeleton } from "@/components/fish/weigh-screen";

export const metadata: Metadata = { title: "Đang cân cá · Retreat Tây Ninh" };

/** Two quick taps on a key must not zoom the page. */
export const viewport: Viewport = {
  themeColor: "#f9f7f2",
  maximumScale: 1,
};

/**
 * The weighing screen (FR-W02), outside the console: the keypad needs the whole phone. The
 * page is the same for everybody and holds no figures, so that a phone can keep it and
 * open it without a network; the lot is read in the browser.
 */
export default function WeighPage() {
  return (
    <>
      <Suspense fallback={<WeighSkeleton />}>
        <WeighScreen />
      </Suspense>
      <AskHost />
    </>
  );
}
