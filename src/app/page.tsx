import { BedDouble, Boxes, CalendarCheck, Wallet } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

const modules = [
  {
    title: "Phòng",
    description: "Loại phòng, giá và trạng thái từng phòng.",
    icon: BedDouble,
  },
  {
    title: "Đặt phòng",
    description: "Phòng trống, đặt phòng, nhận và trả phòng.",
    icon: CalendarCheck,
  },
  {
    title: "Thu chi & quỹ",
    description: "Khoản thu, khoản chi, duyệt chi và số dư từng quỹ.",
    icon: Wallet,
  },
  {
    title: "Kho vật tư",
    description: "Nhập, xuất, chuyển kho và cảnh báo tồn kho.",
    icon: Boxes,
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
          Quản lý resort ở một nơi.
        </h1>
        <p className="max-w-2xl text-lg text-muted-foreground">
          Phòng, đặt phòng, khách, dịch vụ, thu chi và kho vật tư.
        </p>
        <div className="flex gap-3">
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
