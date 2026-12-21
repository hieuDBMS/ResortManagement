"use client";

import { Music, Square } from "lucide-react";
import { useEffect } from "react";

import { VideoWindow } from "@/festive/components/video-window";
import { useFestive } from "@/festive/core/store";
import {
  playMusic,
  stopMusic,
  useMusicFailed,
  usePlaying,
} from "@/festive/music/player";
import { Button } from "@/components/ui/button";

/**
 * The places in the app that a theme may decorate. Each box has its size and
 * colour from festive.css before the first paint, and the art fades in when it has
 * loaded, so nothing moves (NFR-13). Without a theme the boxes are not displayed.
 */

/** Once, in the root layout: what moves behind every screen, and the video window. */
export function FestivePage() {
  const { art } = useFestive();
  // Another theme has other songs.
  useEffect(() => stopMusic, [art]);
  return (
    <>
      <div aria-hidden data-festive-part="page">
        {art?.Page ? <art.Page /> : null}
      </div>
      <VideoWindow />
    </>
  );
}

/** Inside a positioned header, at its bottom edge. */
export function FestiveTrim() {
  const { art } = useFestive();
  return (
    <span aria-hidden data-festive-part="trim">
      {art?.Trim ? <art.Trim /> : null}
    </span>
  );
}

/** Inside the positioned box of the logo. */
export function FestiveBrand() {
  const { art } = useFestive();
  return (
    <span aria-hidden data-festive-part="brand">
      {art?.Brand ? <art.Brand /> : null}
    </span>
  );
}

/** Behind the sign-in form; its parent is positioned and `isolate`. */
export function FestiveBackdrop() {
  const { art } = useFestive();
  return (
    <div aria-hidden data-festive-part="backdrop" data-festive-surface="scene">
      <div data-festive-part="land">{art?.Scene ? <art.Scene /> : null}</div>
    </div>
  );
}

/** The greeting on the overview, with a button for the music. */
export function FestiveHero() {
  const { art, today } = useFestive();
  const greeting = art?.greeting(today);
  return (
    <section
      aria-label="Lời chúc ngày lễ"
      data-festive-part="hero"
      data-festive-surface="scene"
    >
      <div aria-hidden data-festive-part="land">
        {art?.Scene ? <art.Scene /> : null}
      </div>
      {greeting ? (
        <div className="relative flex h-full flex-col items-start justify-between p-3 sm:p-4">
          <div>
            <p className="text-lg leading-6 font-semibold sm:text-xl">
              {greeting.title}
            </p>
            <p className="text-sm leading-5">{greeting.note}</p>
          </div>
          <MusicButton />
        </div>
      ) : null}
    </section>
  );
}

function MusicButton() {
  const { art } = useFestive();
  const playing = usePlaying();
  const failed = useMusicFailed();
  const songs = art?.songs;
  if (!songs?.length) return null;
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => (playing ? stopMusic() : playMusic(songs))}
    >
      {playing ? <Square aria-hidden /> : <Music aria-hidden />}
      {playing
        ? "Dừng nhạc"
        : failed
          ? "Không phát được, thử lại"
          : "Nghe nhạc"}
    </Button>
  );
}
