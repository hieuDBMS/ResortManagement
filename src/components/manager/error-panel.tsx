"use client";

import { RotateCw } from "lucide-react";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";

/** Content of every error.tsx: says what happened and offers to try again. */
export function ErrorPanel({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  // Nothing typed is left to lose here, so try again as soon as it may work.
  useEffect(() => {
    const onOnline = () => retry();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [retry]);
  const digest =
    error instanceof Error && "digest" in error ? String(error.digest) : "";

  return (
    <div
      role="alert"
      className="mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-16 text-center"
    >
      <h2 className="text-lg font-semibold">Không tải được trang này</h2>
      <p className="text-sm text-muted-foreground">
        Có thể mạng hoặc máy chủ dữ liệu đang gián đoạn. Dữ liệu đã lưu không bị
        ảnh hưởng.
      </p>
      <Button onClick={() => retry()}>
        <RotateCw aria-hidden />
        Thử lại
      </Button>
      {digest ? (
        <p className="font-mono text-xs text-muted-foreground">
          Mã lỗi: {digest}
        </p>
      ) : null}
    </div>
  );
}
