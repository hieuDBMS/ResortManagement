# 0018. Holiday themes: a module of their own, chosen before the first paint

- Status: accepted
- Date: 2026-12-21
- Builds on: [ADR 0013](0013-fit-the-free-plans.md)

## Context

The console should be decorated for holidays, with music if possible, and the next
theme should be easy to add (FR-M07). The pages are prerendered, nothing may jump on
a phone (NFR-13), and the app runs on free plans (NFR-12). People read money
figures here, so decoration must never get in the way.

## Decision

- **One folder, `src/festive`.** The app only places a few components (`FestiveHero`,
  `FestiveTrim`, ...) and knows no theme. A theme is a folder and an entry in
  `registry.ts`.
- **The browser decides, not the server.** A small script in `<head>` sets
  `data-festive` on `<html>` from the date in Vietnam and the choice in
  `localStorage`. A cookie read on the server would make every page dynamic.
- **Colours are CSS tokens, art is loaded on demand.** The CSS of every theme is always
  there; its pictures are a separate file, loaded only while it is on.
  The boxes have their size and colour before that, so nothing moves.
- **Snow falls behind the cards**, as two repeating pictures moved with `transform`.
- **Music is a few MP3 files in `public/festive`**, recordings in the public domain or
  licensed for this use, loaded one at a time and only after a tap. A first version made
  the sound from notes with Web Audio; real recordings sound better.
- **Songs under copyright are played by YouTube**, from the owner's own video, in a small window
  that loads only after a tap. YouTube wants its player visible and at least 200 px high.

## Consequences

- A theme can be removed by deleting its folder, its entry and its `@import`.
- The choice holds for one browser. A theme set by the manager for everybody would need
  a table.
- The date rule exists twice, as a function and as the script; `season.test.ts` holds them
  against each other.
- The files add about 17 MB to the repository, and every song played is 3 to 7 MB of traffic.
- A YouTube video needs the network, may show advertising, and its owner can take it away.
