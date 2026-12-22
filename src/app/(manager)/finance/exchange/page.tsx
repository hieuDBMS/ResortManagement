import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { ExchangeView } from "@/components/finance/exchange/exchange-view";
import { LoadError } from "@/components/finance/load-error";
import { PageHeader } from "@/components/manager/page-header";
import {
  CardSkeleton,
  Loading,
  Skeleton,
  TableSkeleton,
} from "@/components/manager/skeletons";
import { getCurrentUser } from "@/lib/auth";
import { getExchangeRates } from "@/lib/exchange/data";

export const metadata: Metadata = { title: "Đổi ngoại tệ · Retreat Tây Ninh" };

export default function ExchangePage() {
  return (
    <>
      <PageHeader
        title="Đổi ngoại tệ"
        description="Quy đổi giữa tiền Việt và ngoại tệ. Tỷ giá tự cập nhật khi đang mở màn hình."
      />
      <Suspense fallback={<ExchangeSkeleton />}>
        <ExchangeContent />
      </Suspense>
    </>
  );
}

function ExchangeSkeleton() {
  return (
    <Loading className="space-y-4">
      <Skeleton className="h-11.5 w-56 sm:h-5.5" />
      <CardSkeleton bodyClassName="h-87 md:h-46" />
      <TableSkeleton />
    </Loading>
  );
}

async function ExchangeContent() {
  await prefetch(); // Ask the bank only when the user heads here.
  await getCurrentUser();
  const rates = await getExchangeRates();
  if (!rates) {
    return (
      <LoadError message="Chưa lấy được tỷ giá: cả Vietcombank và nguồn dự phòng đều không trả lời." />
    );
  }
  return <ExchangeView initial={rates} />;
}
