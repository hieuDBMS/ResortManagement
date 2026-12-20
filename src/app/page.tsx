import { ArrowDownLeft, ArrowUpRight, BarChart3, Wallet } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

const modules = [
  {
    title: "Khoản thu",
    description: "Tiền phòng, nhà hàng, spa, tour và sự kiện.",
    icon: ArrowDownLeft,
  },
  {
    title: "Khoản chi",
    description: "Từng món đã mua, giá và hóa đơn chụp từ điện thoại.",
    icon: ArrowUpRight,
  },
  {
    title: "Tài khoản quỹ",
    description: "Số dư tiền mặt, ngân hàng và ví điện tử.",
    icon: Wallet,
  },
  {
    title: "Báo cáo",
    description: "Theo tháng, quý, năm; xuất Excel chi tiết.",
    icon: BarChart3,
  },
];

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-12 px-6 py-16">
      <section className="flex flex-col gap-4">
        <p className="text-sm font-medium text-muted-foreground">
          ResortManagement
        </p>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
          Thu chi của resort ở một nơi.
        </h1>
        <p className="max-w-2xl text-lg text-muted-foreground">
          Ghi khoản thu, khoản chi, xem quỹ và báo cáo, trên máy tính và điện
          thoại.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link href="/dashboard">Vào trang quản lý</Link>
          </Button>
          <Button variant="outline" asChild>
            <a href="https://github.com/hieuDBMS/ResortManagement">
              Xem trên GitHub
            </a>
          </Button>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        {modules.map(({ title, description, icon: Icon }) => (
          <div
            key={title}
            className="rounded-lg border bg-card p-6 text-card-foreground"
          >
            <Icon className="mb-3 size-6 text-muted-foreground" aria-hidden />
            <h2 className="font-semibold">{title}</h2>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
