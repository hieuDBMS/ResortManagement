import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Brand } from "@/components/manager/brand";
import { BrandBackdrop } from "@/components/manager/brand-scene";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Không tìm thấy trang · Retreat Tây Ninh",
};

/** An address that leads nowhere, such as a link cut short in a message. */
export default function NotFound() {
  return (
    <main className="relative isolate flex flex-1 flex-col items-center justify-center gap-7 px-6 pt-16 pb-56 text-center sm:pb-72">
      <BrandBackdrop />
      <Brand size="lg" />
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-balance">
          Không tìm thấy trang này
        </h1>
        <p className="mx-auto max-w-sm text-pretty text-muted-foreground">
          Địa chỉ có thể bị gõ thiếu, hoặc trang đã đổi chỗ. Dữ liệu của resort
          không bị ảnh hưởng.
        </p>
      </div>
      <Button size="lg" asChild>
        <Link href="/dashboard">
          Vào trang quản lý
          <ArrowRight aria-hidden />
        </Link>
      </Button>
    </main>
  );
}
