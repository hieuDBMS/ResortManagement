"use client";

import { Music, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { chooseFestive, useFestive } from "@/festive/core/store";
import {
  playMusic,
  playVideo,
  stopMusic,
  usePlaying,
} from "@/festive/music/player";
import { FESTIVE_THEMES } from "@/festive/registry";

const ITEM = "pointer-coarse:py-2.5";
const SILENT = "";

/** Picks the decoration and the music. The choice holds for this browser. */
export function FestiveMenu() {
  const { choice, art } = useFestive();
  const playing = usePlaying();
  const songs = art?.songs ?? [];
  const videos = art?.videos ?? [];
  const Icon = playing ? Music : Sparkles;
  // A theme that no longer exists counts as "auto", as in activeThemeId().
  const known =
    choice === "off" || FESTIVE_THEMES.some((theme) => theme.id === choice);

  function play(title: string) {
    const video = videos.find((item) => item.title === title);
    const song = songs.findIndex((item) => item.title === title);
    if (video) playVideo(video);
    else if (song >= 0) playMusic(songs, song);
    else stopMusic();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="rounded-full pointer-coarse:size-10"
          aria-label="Trang trí ngày lễ và nhạc"
          title="Trang trí ngày lễ và nhạc"
        >
          <Icon aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel>Trang trí ngày lễ</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          aria-label="Trang trí ngày lễ"
          value={known ? choice : "auto"}
          onValueChange={chooseFestive}
        >
          <DropdownMenuRadioItem value="auto" className={ITEM}>
            Tự động theo ngày
          </DropdownMenuRadioItem>
          {FESTIVE_THEMES.map((theme) => (
            <DropdownMenuRadioItem
              key={theme.id}
              value={theme.id}
              className={ITEM}
            >
              {theme.name}
            </DropdownMenuRadioItem>
          ))}
          <DropdownMenuRadioItem value="off" className={ITEM}>
            Không trang trí
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        {songs.length + videos.length > 0 ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Nhạc</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              aria-label="Nhạc"
              value={playing ?? SILENT}
              onValueChange={play}
            >
              <DropdownMenuRadioItem value={SILENT} className={ITEM}>
                Tắt nhạc
              </DropdownMenuRadioItem>
              {songs.map(({ title }) => (
                <DropdownMenuRadioItem
                  key={title}
                  value={title}
                  className={ITEM}
                >
                  {title}
                </DropdownMenuRadioItem>
              ))}
              {videos.map(({ title }) => (
                <DropdownMenuRadioItem
                  key={title}
                  value={title}
                  className={ITEM}
                >
                  {title}
                  <span className="ml-auto text-xs text-muted-foreground">
                    YouTube
                  </span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
