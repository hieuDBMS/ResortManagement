import { Suspense, type ReactNode } from "react";

import { Brand } from "@/components/manager/brand";
import { MobileNav } from "@/components/manager/mobile-nav";
import { SidebarNav } from "@/components/manager/sidebar-nav";
import { UserMenu, UserMenuSkeleton } from "@/components/manager/user-menu";

export default function ManagerLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-1">
      <aside className="sticky top-0 hidden h-svh w-64 shrink-0 overflow-y-auto border-r bg-muted/30 lg:block">
        <div className="flex h-14 items-center border-b px-4">
          <Brand />
        </div>
        <SidebarNav />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur lg:px-8">
          <MobileNav />
          <span
            className="rounded-full border border-dashed px-2.5 py-0.5 text-xs text-muted-foreground"
            title="Hóa đơn, thu chi, duyệt chi, quỹ và báo cáo dùng dữ liệu thật. Phòng, đặt phòng, khách, dịch vụ, chuyển quỹ, kho và cài đặt vẫn là dữ liệu mẫu."
          >
            Một phần dữ liệu mẫu
          </span>
          <div className="flex-1" />
          <Suspense fallback={<UserMenuSkeleton />}>
            <UserMenu />
          </Suspense>
        </header>
        <main className="flex-1 px-4 py-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
