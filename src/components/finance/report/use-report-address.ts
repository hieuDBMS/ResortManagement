"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

import {
  parseCompare,
  parseRange,
  parseView,
  REPORT_PATH,
  reportQuery,
} from "@/lib/finance/range";

/** What the address says about the report, and links that change one thing of it. */
export function useReportAddress(today: string) {
  const params = Object.fromEntries(useSearchParams());
  const router = useRouter();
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
      `${REPORT_PATH}?${reportQuery(query, mode, part)}`,
    go: (url: string) =>
      startTransition(() => router.push(url, { scroll: false })),
  };
}
