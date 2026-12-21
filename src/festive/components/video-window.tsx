"use client";

import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { stopMusic, useVideo } from "@/festive/music/player";

/**
 * YouTube's player in the corner; it stays while the user goes from screen to
 * screen. Nothing is asked of YouTube before a video is picked. Its rules: always
 * visible, nothing on top of it, at least 200 px on each side. It sits above the
 * round button of the phone's lists.
 */
export function VideoWindow() {
  const video = useVideo();
  if (!video) return null;
  const { title, youtubeId } = video;
  const query = new URLSearchParams({
    autoplay: "1",
    playsinline: "1",
    // Repeating one video needs it as a playlist of its own.
    loop: "1",
    playlist: youtubeId,
  });
  return (
    <section
      aria-label="Nhạc từ YouTube"
      className="fixed right-4 bottom-[calc(var(--tab-bar)+5rem)] z-20 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-lg lg:bottom-4 print:hidden"
    >
      <div className="flex items-center justify-between gap-2 py-1 pr-1 pl-3">
        <p className="truncate text-sm font-medium">{title}</p>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Đóng video"
          onClick={stopMusic}
        >
          <X aria-hidden />
        </Button>
      </div>
      <iframe
        key={youtubeId}
        title={`${title} trên YouTube`}
        src={`https://www.youtube-nocookie.com/embed/${youtubeId}?${query}`}
        allow="autoplay; encrypted-media; picture-in-picture"
        referrerPolicy="strict-origin-when-cross-origin"
        allowFullScreen
        className="block h-50 w-full"
      />
    </section>
  );
}
