import { Suspense, type ReactNode } from "react";

import { Brand } from "@/components/manager/brand";
import { LiveStatus } from "@/components/manager/live-status";
import { MobileTabBar } from "@/components/manager/mobile-nav";
import { SampleDataBadge } from "@/components/manager/sample-data-badge";
import { SidebarNav } from "@/components/manager/sidebar-nav";
import { UserMenu, UserMenuSkeleton } from "@/components/manager/user-menu";

export default function ManagerLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-1">
      <aside className="sticky top-0 hidden h-svh w-64 shrink-0 overflow-y-auto border-r bg-muted/30 lg:block print:hidden">
        <div className="flex h-14 items-center border-b px-4">
          <Brand />
        </div>
        <SidebarNav />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background px-4 lg:px-8 print:hidden">
          <div className="shrink-0 lg:hidden">
            <Brand compact />
          </div>
          <Suspense fallback={null}>
            <SampleDataBadge />
          </Suspense>
          <div className="flex-1" />
          <LiveStatus />
          <Suspense fallback={<UserMenuSkeleton />}>
            <UserMenu />
          </Suspense>
        </header>
        <main className="flex-1 px-4 pt-4 pb-[calc(var(--tab-bar)+1.5rem)] sm:pt-6 lg:px-8 print:p-0">
          {children}
        </main>
        <MobileTabBar />
      </div>
    </div>
  );
}
