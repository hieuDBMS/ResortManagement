"use client";

import { RotateCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { serverReachable } from "@/lib/connection";
import { cn } from "@/lib/utils";

/** Loads the screen's data again, for a part that could not read its data. */
export function RetryButton() {
  const router = useRouter();
  const [checking, setChecking] = useState(false);
  const [unreachable, setUnreachable] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const pending = checking || refreshing;

  async function retry() {
    setChecking(true);
    const reachable = await serverReachable();
    setChecking(false);
    setUnreachable(!reachable);
    if (reachable) startTransition(() => router.refresh());
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" size="sm" disabled={pending} onClick={retry}>
        <RotateCw
          aria-hidden
          className={cn(pending && "animate-spin motion-reduce:animate-none")}
        />
        {pending ? "Đang thử lại..." : "Thử lại"}
      </Button>
      {unreachable && !pending ? (
        <p role="alert" className="text-sm text-muted-foreground">
          Chưa kết nối được máy chủ. Kiểm tra mạng rồi thử lại.
        </p>
      ) : null}
    </div>
  );
}
