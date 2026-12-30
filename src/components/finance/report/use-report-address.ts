"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

import { useBook } from "@/components/finance/book";
import { BOOKS } from "@/lib/finance/books";
import {
  parseCompare,
  parseRange,
  parseView,
  reportQuery,
} from "@/lib/finance/range";

/** What the address says about the report, and links that change one thing of it. */
export function useReportAddress(today: string) {
  const params = Object.fromEntries(useSearchParams());
  const router = useRouter();
  const { report } = BOOKS[useBook()];
  const [pending, startTransition] = useTransition();
  const range = parseRange(params, today);
  const compare = parseCompare(params);
  const view = parseView(params.view);
  return {
    range,
    compare,
    view,
    /** True while another period is on its way from the server. */
    pending,
    href: (query: string, mode = compare, part = view) =>
      `${report.href}?${reportQuery(query, mode, part)}`,
    go: (url: string) =>
      startTransition(() => router.push(url, { scroll: false })),
  };
}
