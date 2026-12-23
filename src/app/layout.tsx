import type { Metadata, Viewport } from "next";
import { Fraunces, Geist, Geist_Mono } from "next/font/google";

import { OfflinePage } from "@/components/offline-page";
import { FestivePage } from "@/festive/components/festive-parts";
import { festiveScript } from "@/festive/core/season";
import { FESTIVE_THEMES } from "@/festive/registry";
import { appearanceScript } from "@/lib/appearance";

import "./globals.css";

// Text must not change its width once it can be read (NFR-11). Letters with
// Vietnamese marks are in a file of their own, so it is preloaded too. With
// "optional" a font that comes late is used from the next page load on.
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "vietnamese"],
  display: "optional",
});

// The resort's name and page titles: a soft serif with Vietnamese marks.
const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin", "vietnamese"],
  display: "optional",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "optional",
});

export const metadata: Metadata = {
  title: "Retreat Tây Ninh",
  description:
    "Bảng quản lý của Retreat Tây Ninh: thu chi, kho, mua hàng, chấm công và báo cáo.",
  applicationName: "Retreat Tây Ninh",
};

/**
 * The colour of the phone's browser bar: the page's own ivory. In the dark the
 * appearance script puts another one before it.
 */
export const viewport: Viewport = { themeColor: "#f9f7f2" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="vi"
      // These scripts add a class and attributes before React arrives.
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${fraunces.variable} h-full antialiased`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: appearanceScript + festiveScript(FESTIVE_THEMES),
          }}
        />
      </head>
      <body className="flex min-h-full flex-col">
        <FestivePage />
        {children}
        <OfflinePage />
      </body>
    </html>
  );
}
