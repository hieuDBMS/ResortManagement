import { Suspense, type ReactNode } from "react";

import { Brand } from "@/components/manager/brand";
import { BrandScene } from "@/components/manager/brand-scene";
import { LiveStatus } from "@/components/manager/live-status";
import { MobileTabBar } from "@/components/manager/mobile-nav";
import { SidebarNav } from "@/components/manager/sidebar-nav";
import { UserMenu, UserMenuSkeleton } from "@/components/manager/user-menu";
import { RequestAlerts } from "@/components/purchasing/request-alerts";
import { FestiveMenu } from "@/festive/components/festive-menu";
import { FestiveTrim } from "@/festive/components/festive-parts";

export default function ManagerLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-1">
      <aside className="sticky top-0 hidden h-svh w-64 shrink-0 flex-col overflow-y-auto border-r bg-secondary/50 lg:flex print:hidden">
        <div
          data-festive-surface="header"
          className="relative flex h-14 shrink-0 items-center border-b px-4"
        >
          <Brand />
          <FestiveTrim />
        </div>
        <SidebarNav />
        <BrandScene className="mt-auto h-24 w-full shrink-0 opacity-70" />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          data-festive-surface="header"
          className="sticky top-0 z-20 flex h-14 items-center gap-1.5 border-b bg-background px-4 shadow-[0_1px_0_rgb(0_0_0/0.02)] sm:gap-3 lg:px-8 print:hidden"
        >
          <div className="shrink-0 lg:hidden">
            <Brand compact />
          </div>
          <div className="flex-1" />
          <LiveStatus />
          <FestiveMenu />
          <Suspense fallback={<UserMenuSkeleton />}>
            <RequestAlerts />
            <UserMenu />
          </Suspense>
          <FestiveTrim />
        </header>
        <main className="flex-1 px-4 pt-4 pb-[calc(var(--tab-bar)+1.5rem)] sm:pt-6 lg:px-8 print:p-0">
          {children}
        </main>
        <MobileTabBar />
      </div>
    </div>
  );
}
