"use client";

import { ImageUp, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import { ask } from "@/components/manager/ask";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { dropPicture, sendPictures, useOutbox } from "@/lib/receipts/outbox";
import { cn } from "@/lib/utils";

/**
 * Photos of bills on their way to Drive (FR-F26), in the header of every screen: they are
 * sent while the person goes on working, and after the app was closed. Shows nothing while
 * nothing waits.
 */
export function PictureOutbox() {
  const { waiting, sending, message } = useOutbox();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const send = () => {
      if (!document.hidden) void sendPictures();
    };
    send();
    window.addEventListener("online", send);
    document.addEventListener("visibilitychange", send);
    return () => {
      window.removeEventListener("online", send);
      document.removeEventListener("visibilitychange", send);
    };
  }, []);

  if (waiting.length === 0) {
    // Everything was sent while the list was open: the next photo must not open it again.
    if (open) setOpen(false);
    return null;
  }
  const refused = waiting.filter((picture) => picture.refused);
  const stuck = refused.length > 0 || (!sending && message !== undefined);
  const label = sending
    ? `Đang gửi ${waiting.length} ảnh hóa đơn`
    : `${waiting.length} ảnh hóa đơn chưa gửi`;
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="relative rounded-full pointer-coarse:size-10"
        aria-label={label}
        title={label}
        onClick={() => setOpen(true)}
      >
        {sending ? (
          <Loader2
            aria-hidden
            className="animate-spin motion-reduce:animate-none"
          />
        ) : (
          <ImageUp aria-hidden />
        )}
        <span
          aria-hidden
          className={cn(
            "absolute -top-0.5 -right-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full px-1 text-[0.6875rem] leading-none font-semibold tabular-nums ring-2 ring-background",
            stuck
              ? "bg-status-critical text-white"
              : "bg-foreground text-background",
          )}
        >
          {waiting.length}
        </span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{label}</DialogTitle>
            <DialogDescription>
              {message ??
                "Ảnh được gửi lên Google Drive trong lúc bạn làm việc khác."}
            </DialogDescription>
          </DialogHeader>
          <ul className="max-h-80 divide-y overflow-y-auto rounded-lg border">
            {waiting.map((picture) => (
              <li
                key={picture.key}
                className="flex items-center gap-3 px-3 py-2 text-sm"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{picture.name}</span>
                  <span
                    className={cn(
                      "block text-xs",
                      picture.refused
                        ? "text-destructive"
                        : "text-muted-foreground",
                    )}
                  >
                    {picture.refused ?? "Còn nằm trong máy này"}
                  </span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Bỏ ảnh ${picture.name}`}
                  onClick={async () => {
                    const sure = await ask({
                      title: "Bỏ ảnh này?",
                      text: "Ảnh sẽ không được lưu.",
                      yes: "Bỏ ảnh",
                      destructive: true,
                    });
                    if (sure) void dropPicture(picture);
                  }}
                >
                  Bỏ
                </Button>
              </li>
            ))}
          </ul>
          {waiting.length > refused.length ? (
            <DialogFooter>
              <Button
                type="button"
                disabled={sending}
                onClick={() => void sendPictures()}
              >
                {sending ? "Đang gửi..." : "Gửi ngay"}
              </Button>
            </DialogFooter>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
