import { ChefHat, QrCode } from "lucide-react";
import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { LoadError } from "@/components/finance/load-error";
import { MenuView } from "@/components/menu/menu-view";
import { NavLink } from "@/components/manager/nav-link";
import { PageHeader } from "@/components/manager/page-header";
import {
  ListToolsSkeleton,
  Loading,
  Skeleton,
  TableSkeleton,
} from "@/components/manager/skeletons";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { getMenuForStaff } from "@/lib/menu/data";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Thực đơn · Retreat Tây Ninh" };

export default function MenuPage() {
  return (
    <>
      <PageHeader
        title="Thực đơn"
        description="Món, ảnh và giá khách thấy khi quét mã QR. Viết tiếng Việt, khách đọc bằng ngôn ngữ của họ."
      >
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <NavLink href="/menu/places">
              <QrCode aria-hidden />
              Mã QR
            </NavLink>
          </Button>
          <Button variant="outline" asChild>
            <NavLink href="/orders">
              <ChefHat aria-hidden />
              Đơn gọi món
            </NavLink>
          </Button>
        </div>
      </PageHeader>
      <Suspense
        fallback={
          <Loading className="space-y-4">
            <ListToolsSkeleton className="flex-col sm:flex-row" />
            <div className="space-y-2">
              <Skeleton className="h-9 w-40 pointer-coarse:h-11" />
              <TableSkeleton />
            </div>
          </Loading>
        }
      >
        <MenuContent />
      </Suspense>
    </>
  );
}

async function MenuContent() {
  await prefetch();
  const [menu, user] = await Promise.all([getMenuForStaff(), getCurrentUser()]);
  if (menu.error !== null) {
    return <LoadError title="Chưa đọc được thực đơn" message={menu.error} />;
  }
  return (
    <MenuView
      menu={menu.data}
      canEdit={user.isManager}
      canHandle={can(user.role, "handleOrders")}
    />
  );
}
