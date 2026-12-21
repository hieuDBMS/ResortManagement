import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import { OfflinePage } from "@/components/offline-page";
import { FestivePage } from "@/festive/components/festive-parts";
import { festiveScript } from "@/festive/core/season";
import { FESTIVE_THEMES } from "@/festive/registry";

import "./globals.css";

// Text must not change its width once it can be read (NFR-11). Letters with
// Vietnamese marks are in a file of their own, so it is preloaded too. With
// "optional" a font that comes late is used from the next page load on.
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "vietnamese"],
  display: "optional",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "optional",
});

export const metadata: Metadata = {
  title: "ResortManagement",
  description: "Sổ thu chi của resort: khoản thu, khoản chi, quỹ và báo cáo.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="vi"
      // festiveScript adds an attribute before React arrives.
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{ __html: festiveScript(FESTIVE_THEMES) }}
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
