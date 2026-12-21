import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { FestiveMenu } from "@/festive/components/festive-menu";
import { FestiveHero, FestivePage } from "@/festive/components/festive-parts";
import { chooseFestive } from "@/festive/core/store";

class FakeAudio extends EventTarget {
  static all: FakeAudio[] = [];
  volume = 1;
  paused = true;
  src = "";
  constructor() {
    super();
    FakeAudio.all.push(this);
  }
  play = vi.fn(async () => {
    this.paused = false;
  });
  pause = vi.fn(() => {
    this.paused = true;
  });
  removeAttribute = () => {
    this.src = "";
  };
}
const sounding = () =>
  FakeAudio.all.filter((audio) => !audio.paused).map((audio) => audio.src);

const shown = () => document.documentElement.getAttribute("data-festive");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.parse("2026-12-21T05:00Z") });
  vi.stubGlobal("Audio", FakeAudio);
  localStorage.clear();
  FakeAudio.all = [];
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function show() {
  return render(
    <>
      <FestivePage />
      <FestiveMenu />
      <FestiveHero />
    </>,
  );
}
const openMenu = () =>
  fireEvent.keyDown(
    screen.getByRole("button", { name: "Trang trí ngày lễ và nhạc" }),
    { key: "Enter" },
  );

it("decorates by the calendar, and stops when told to (FR-M07)", async () => {
  show();
  expect(await screen.findByText("Giáng sinh an lành")).toBeInTheDocument();
  expect(shown()).toBe("christmas");

  openMenu();
  fireEvent.click(
    screen.getByRole("menuitemradio", { name: "Không trang trí" }),
  );
  expect(shown()).toBeNull();
  expect(screen.queryByText("Giáng sinh an lành")).not.toBeInTheDocument();
  expect(localStorage.getItem("festive")).toBe("off");
});

it("opens a song under copyright on YouTube, one sound at a time", async () => {
  show();
  fireEvent.click(await screen.findByRole("button", { name: "Nghe nhạc" }));
  expect(screen.queryByTitle(/Last Christmas/)).not.toBeInTheDocument();

  openMenu();
  fireEvent.click(
    screen.getByRole("menuitemradio", { name: /Last Christmas/ }),
  );
  expect(screen.getByTitle(/Last Christmas/)).toHaveAttribute(
    "src",
    expect.stringContaining("youtube-nocookie.com/embed/"),
  );
  expect(sounding()).toEqual([]);

  fireEvent.click(screen.getByRole("button", { name: "Đóng video" }));
  expect(screen.queryByTitle(/Last Christmas/)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Nghe nhạc" })).toBeInTheDocument();
});

it("plays music only after a click, one song after another, until told to stop", async () => {
  show();
  const play = await screen.findByRole("button", { name: "Nghe nhạc" });
  expect(FakeAudio.all).toEqual([]);
  fireEvent.click(play);
  expect(sounding()).toEqual(["/festive/christmas/jingle-bells.mp3"]);

  openMenu();
  fireEvent.click(screen.getByRole("menuitemradio", { name: "Silent Night" }));
  expect(sounding()).toEqual(["/festive/christmas/silent-night.mp3"]);

  // After the last song comes the first.
  act(() => void FakeAudio.all.at(-1)!.dispatchEvent(new Event("ended")));
  expect(sounding()).toEqual(["/festive/christmas/jingle-bells.mp3"]);
  expect(screen.getByRole("button", { name: "Dừng nhạc" })).toBeInTheDocument();

  act(() => chooseFestive("off"));
  expect(sounding()).toEqual([]);
  act(() => chooseFestive("christmas"));
  expect(
    await screen.findByRole("button", { name: "Nghe nhạc" }),
  ).toBeInTheDocument();
});

it("says so when a song cannot be loaded", async () => {
  show();
  fireEvent.click(await screen.findByRole("button", { name: "Nghe nhạc" }));
  act(() => void FakeAudio.all[0].dispatchEvent(new Event("error")));
  fireEvent.click(
    screen.getByRole("button", { name: "Không phát được, thử lại" }),
  );
  expect(
    await screen.findByRole("button", { name: "Dừng nhạc" }),
  ).toBeInTheDocument();
});
