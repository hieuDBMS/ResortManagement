import { QrCode, UtensilsCrossed } from "lucide-react";
import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { LoadError } from "@/components/finance/load-error";
import { KitchenView } from "@/components/menu/kitchen-view";
import { NavLink } from "@/components/manager/nav-link";
import { PageHeader } from "@/components/manager/page-header";
import { Loading, Skeleton } from "@/components/manager/skeletons";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { getOrderingOpen } from "@/lib/menu/data";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Đơn gọi món · Retreat Tây Ninh" };

export default function OrdersPage() {
  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title="Đơn gọi món"
          description="Đơn khách gửi từ mã QR hiện ở đây ngay lập tức. Để màn hình này mở ở bếp, kết nối máy in Bluetooth và bật “Tự in đơn mới”."
        >
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <NavLink href="/menu">
                <UtensilsCrossed aria-hidden />
                Thực đơn, hết món
              </NavLink>
            </Button>
            <Button variant="outline" asChild>
              <NavLink href="/menu/places">
                <QrCode aria-hidden />
                Mã QR
              </NavLink>
            </Button>
          </div>
        </PageHeader>
      </div>
      <Suspense
        fallback={
          <Loading>
            {/* The connection and the printer, then the line for messages. */}
            <Skeleton className="h-60 rounded-2xl sm:h-31 pointer-coarse:sm:h-35" />
            <Skeleton className="mt-9 h-10 w-80 max-w-full rounded-xl pointer-coarse:h-11" />
          </Loading>
        }
      >
        <OrdersContent />
      </Suspense>
    </>
  );
}

async function OrdersContent() {
  await prefetch();
  const [open, user] = await Promise.all([getOrderingOpen(), getCurrentUser()]);
  if (open.error !== null) {
    return <LoadError title="Chưa đọc được đơn gọi món" message={open.error} />;
  }
  return (
    <KitchenView
      canHandle={can(user.role, "handleOrders")}
      orderingOpen={open.data}
    />
  );
}
