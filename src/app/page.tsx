import { BedDouble, CalendarCheck, Receipt, Users } from "lucide-react";

import { Button } from "@/components/ui/button";

const modules = [
  {
    title: "Rooms",
    description: "Room types, rates and live status.",
    icon: BedDouble,
  },
  {
    title: "Bookings",
    description: "Availability, reservations, check-in and check-out.",
    icon: CalendarCheck,
  },
  {
    title: "Guests",
    description: "Guest profiles and stay history.",
    icon: Users,
  },
  {
    title: "Billing",
    description: "Invoices for stays and resort services.",
    icon: Receipt,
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
          Run your resort from one place.
        </h1>
        <p className="max-w-2xl text-lg text-muted-foreground">
          Rooms, bookings, guests, services and billing, built with Next.js and
          Supabase.
        </p>
        <div className="flex gap-3">
          <Button>Get started</Button>
          <Button variant="outline" asChild>
            <a href="https://github.com/hieuDBMS/ResortManagement">
              View on GitHub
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
