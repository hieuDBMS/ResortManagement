"use client";

import { useSyncExternalStore } from "react";

import type { FestiveSong, FestiveVideo } from "@/festive/core/types";

/**
 * Plays the songs of a theme. It lives outside the components, so the music goes on
 * from screen to screen. Browsers only allow sound after a click, and a song is
 * only downloaded then, so nothing ever starts by itself.
 */

const VOLUME = 0.6;

type State = {
  /** Title of the song or video. */
  playing: string | null;
  video: FestiveVideo | null;
  failed: boolean;
};
const SILENT: State = { playing: null, video: null, failed: false };

let state = SILENT;
let stopSong: (() => void) | null = null;
const listeners = new Set<() => void>();

function set(next: State) {
  state = next;
  listeners.forEach((listener) => listener());
}

/** Plays from `songs[start]` on, one after another, until stopMusic(). */
export function playMusic(songs: FestiveSong[], start = 0) {
  stopMusic();
  const audio = new Audio();
  audio.volume = VOLUME;
  let index = start;
  let current = true;

  function play() {
    audio.src = songs[index].src;
    set({ ...SILENT, playing: songs[index].title });
    audio.play().catch(fail);
  }
  function fail() {
    // Stopping while a song loads also ends up here: that is no failure.
    if (!current) return;
    stopMusic();
    set({ ...SILENT, failed: true });
  }

  // The same element for every song: phones allow it to go on without a new tap.
  audio.addEventListener("ended", () => {
    if (!current) return;
    index = (index + 1) % songs.length;
    play();
  });
  audio.addEventListener("error", fail);
  stopSong = () => {
    current = false;
    audio.pause();
    // Ends the download too.
    audio.removeAttribute("src");
  };
  play();
}

/** Shows the small YouTube window (components/video-window.tsx). */
export function playVideo(video: FestiveVideo) {
  stopMusic();
  set({ ...SILENT, playing: video.title, video });
}

export function stopMusic() {
  stopSong?.();
  stopSong = null;
  set(SILENT);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function usePlayer(): State {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => SILENT,
  );
}

/** The title of the song or video that is playing, or null. */
export const usePlaying = () => usePlayer().playing;

export const useVideo = () => usePlayer().video;

/** The last song could not be loaded, for example without a network. */
export const useMusicFailed = () => usePlayer().failed;
