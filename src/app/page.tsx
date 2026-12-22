import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Boxes,
  CalendarCheck,
  ShoppingCart,
} from "lucide-react";
import Link from "next/link";

import { Brand } from "@/components/manager/brand";
import { BrandBackdrop } from "@/components/manager/brand-scene";
import { Button } from "@/components/ui/button";

const modules = [
  {
    title: "Khoản thu",
    description:
      "Tiền phòng, nhà hàng, hồ bơi và sự kiện, kể cả từ ảnh hóa đơn.",
    icon: ArrowDownLeft,
  },
  {
    title: "Khoản chi",
    description: "Từng món đã mua, giá và hóa đơn chụp từ điện thoại.",
    icon: ArrowUpRight,
  },
  {
    title: "Kho",
    description: "Nhập, xuất và tồn của từng mặt hàng, theo từng ngày.",
    icon: Boxes,
  },
  {
    title: "Mua hàng",
    description: "Đề xuất mua, giám đốc duyệt ngay trên điện thoại.",
    icon: ShoppingCart,
  },
  {
    title: "Chấm công",
    description: "Ngày công, tăng ca và bảng lương của nhân viên.",
    icon: CalendarCheck,
  },
  {
    title: "Báo cáo",
    description: "Theo tháng, quý, năm; xuất Excel chi tiết.",
    icon: BarChart3,
  },
];

export default function Home() {
  return (
    <main className="relative isolate flex flex-1 flex-col">
      <BrandBackdrop />
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-12 px-6 pt-10 pb-56 sm:pt-16 sm:pb-72">
        <header className="flex items-center justify-between gap-4">
          <Brand />
          <Button variant="ghost" asChild>
            <Link href="/login">Đăng nhập</Link>
          </Button>
        </header>

        <section className="flex animate-rise flex-col gap-5 motion-reduce:animate-none">
          <p className="text-xs font-semibold tracking-[0.22em] text-brand-clay uppercase">
            Bảng quản lý resort
          </p>
          <h1 className="max-w-3xl font-display text-4xl font-semibold tracking-tight text-balance sm:text-6xl">
            Mọi việc của Retreat Tây&nbsp;Ninh, gọn trong một nơi.
          </h1>
          <p className="max-w-2xl text-lg text-pretty text-muted-foreground">
            Thu chi, kho, mua hàng, chấm công và báo cáo, trên máy tính và điện
            thoại.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button size="lg" asChild>
              <Link href="/dashboard">
                Vào trang quản lý
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </div>
        </section>

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map(({ title, description, icon: Icon }) => (
            <div
              key={title}
              className="rounded-xl border bg-card/80 p-5 text-card-foreground shadow-sm"
            >
              <span className="mb-3 flex size-9 items-center justify-center rounded-lg bg-accent text-primary">
                <Icon className="size-4.5" aria-hidden />
              </span>
              <h2 className="font-semibold">{title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {description}
              </p>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}
