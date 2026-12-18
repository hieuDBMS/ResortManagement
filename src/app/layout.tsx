import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import { OfflinePage } from "@/components/offline-page";

import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ResortManagement",
  description:
    "Hệ thống quản lý resort: phòng, đặt phòng, khách, dịch vụ, thu chi và kho.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="vi"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        {children}
        <OfflinePage />
      </body>
    </html>
  );
}
