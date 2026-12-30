import { Suspense, type ReactNode } from "react";

import { FishOutbox } from "@/components/fish/fish-outbox";
import { AppearanceSync, SidebarToggle } from "@/components/manager/appearance";
import { Brand, BrandMark } from "@/components/manager/brand";
import { BrandScene } from "@/components/manager/brand-scene";
import { CommandButton, CommandMenu } from "@/components/manager/command-menu";
import { LiveStatus } from "@/components/manager/live-status";
import { MobileTabBar, MobileTabs } from "@/components/manager/mobile-nav";
import { ScreenTitle } from "@/components/manager/screen-title";
import { SidebarNav } from "@/components/manager/sidebar-nav";
import { UserMenu, UserMenuSkeleton } from "@/components/manager/user-menu";
import { RequestAlerts } from "@/components/purchasing/request-alerts";
import { PictureOutbox } from "@/components/receipts/picture-outbox";
import { FestiveMenu } from "@/festive/components/festive-menu";
import { FestiveTrim } from "@/festive/components/festive-parts";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";

export default function ManagerLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-1">
      <AppearanceSync />
      <div aria-hidden className="ground" />
      <FishOutbox />
      {/* A pane of its own beside the content, with a rim of the ground around it. */}
      <aside className="sticky top-0 hidden h-svh w-(--sidebar) shrink-0 py-2.5 pl-2.5 lg:flex print:hidden">
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden panel rounded-3xl">
          <div
            data-festive-surface="header"
            className="relative flex h-14 shrink-0 items-center px-4 rail:justify-center rail:px-0"
          >
            <span className="rail:hidden">
              <Brand />
            </span>
            <span className="hidden rail:flex">
              <BrandMark />
            </span>
            <FestiveTrim />
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
            <SidebarNav />
            <BrandScene className="mt-auto h-24 w-full shrink-0 opacity-70 rail:hidden" />
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div aria-hidden className="glass-top print:hidden" />
        <header
          data-festive-surface="header"
          className="sticky top-0 z-20 flex h-14 items-center gap-2 px-(--gutter) print:hidden"
        >
          <div className="flex min-w-0 items-center gap-2.5 lg:hidden">
            <Brand compact />
            <ScreenTitle />
          </div>
          <SidebarToggle />
          <Suspense fallback={<CommandButton />}>
            <Commands />
          </Suspense>
          <div className="flex-1" />
          <LiveStatus />
          <PictureOutbox />
          <div className="max-sm:hidden">
            <FestiveMenu />
          </div>
          <Suspense fallback={<UserMenuSkeleton />}>
            <RequestAlerts />
            <UserMenu />
          </Suspense>
          <FestiveTrim />
        </header>
        <main className="flex-1 overflow-x-clip px-(--gutter) pt-4 pb-[calc(var(--tab-bar)+1.5rem)] sm:pt-6 lg:pb-10 print:p-0">
          {children}
        </main>
        <MobileTabBar>
          <Suspense fallback={<MobileTabs />}>
            <TabsOfUser />
          </Suspense>
        </MobileTabBar>
      </div>
    </div>
  );
}

/** What somebody may do is only known once the session has been read. */
async function Commands() {
  const user = await getCurrentUser();
  return <CommandMenu role={user.role} />;
}

async function TabsOfUser() {
  const user = await getCurrentUser();
  return <MobileTabs finance={can(user.role, "readFinance")} />;
}
