# 0031. Glass for what floats, and one set of movements

- Status: accepted, changed on 2026-12-31 (at the end) and by [ADR 0032](0032-kept-screens-open-at-once.md)
- Date: 2026-12-30

## Context

The owner wants the console smoother, to the design trends of 2026, and clear like the "Liquid Glass" of Apple's
systems (FR-M10). The boss reads the report on a phone, so the figures must stay easy to read and nothing may stutter
(NFR-11, NFR-13). Until now bars were solid on purpose: a phone draws a blur again for every line that scrolls past
it. Movements were written where they were needed, each a little different, and closing had none.

## Decision

1. **Three layers** (`src/app/glass.css`). A still, softly lit `ground` behind everything. Cards (`panel`) let it
   through with a tint and **no blur**: the ground does not move, so they cost nothing. Only what floats over the
   content blurs it: the bars at the top and the bottom, the row of the report's parts, floating buttons, menus,
   dialogs and sheets from the bottom (`glass`, `glass-switch`, `glass-thick`). They are few and small. A form that
   fills the screen is solid.
2. **Text is measured, not guessed.** The tints are as clear as text on them allows with the darkest card behind it:
   4.5:1, checked on what is really drawn, in light and dark, from 320 px to 1440 px.
3. **Solid where glass does not help**: phones that report 2 GB of memory or less (`data-solid`, set before the first
   paint), devices set to less transparency, and browsers without `backdrop-filter`. Cards are solid while a holiday
   theme is worn, or its snow and flowers would show among the figures. Paper has none of it.
4. **A few movements** (`src/app/motion.css`), each with one meaning: the mark of what is chosen glides (`glide`,
   `useGlide`), what is pressed gives way (`pressable`), a changed figure settles in (`settle`), another part or screen
   clears up (`arrive`), another period comes from its side (`PeriodMove`), columns stand up (`grow-up`), and sheets
   leave the way they came (`leaving`) or are pulled down (`pullDown`). Only `transform` and `opacity`, under half a
   second, nothing waits for them, none for who asked for less motion. A figure is never counted up.
5. **One movement for a group, never one for each element.** On a phone four times slower than the computer, the
   hundred bars and cards of a report that each moved doubled the work of showing it (47 ms to 100 ms of styles). With
   one movement for each chart and part, changing screens takes as long as before this change.

Rejected:

- **View transitions** between screens and periods (React's `<ViewTransition>`): built and measured. The browser takes
  a picture of the old and the new screen and works out all styles twice, and the longest pause on a slow phone went
  from about 170 ms to 320 ms. The simple movements look nearly the same.
- **A blur on every card**: it looks the same over a still ground and is drawn again while scrolling.
- **Refraction with SVG filters**, as in some imitations of the look: Safari does not draw it, and it is slow.
- **An animation library**: some 30 kB more for what CSS and `element.animate()` do.
- **Counting figures up**: for a moment a wrong amount would be on the screen.

## Consequences

- This replaces the rule that bars which stay while scrolling have no blur. A new floating part takes one of the
  utilities; a blur on anything else needs a measurement on a slow phone first.
- What is behind a card shows through it. A new card uses `panel` and no `bg-card` of its own, unless it must cover
  something, such as a column that stays while a table scrolls sideways.
- Something `fixed` inside a part that moves with `transform` would travel along: `arrive` only fades, and `PeriodMove`
  only fades around a floating button.
- The blur is written out in `behind-glass`, with the prefixed name too, because not every older iPhone reads a variable
  there. Playwright's WebKit for Windows draws no blur at all; the glass can only be judged on Chrome or an iPhone.
- After a change to a tint or a ground colour, contrast has to be checked again in light and dark.

## Changed on 2026-12-31

The blur and the movements made screens stutter; the figures are in ADR 0032. Since then:

- **One glass**: `glass` is only the bar at the bottom of a phone. Everything else that floats is a solid `pane` with
  the same rim (before `glass-thick`): blurred, the menu cost the graphics chip three times as much while it slid in. The
  bar with the report's parts is a pane too: the blur that came with it held the first picture for an eighth of a
  second. The header has a gradient and no blur (`header-veil`).
- **No movement on arrival**: `arrive`, `PeriodMove`, `grow-up` and `settle` are gone. `useSettle` moves the block of
  figures that somebody has just changed, once. The mark of a choice still glides, sheets and dialogs still open
  and close with a movement, and what is pressed gives way.
- What falls on a holiday falls once and comes to rest, and what twinkles stops. Before, the graphics chip was
  busy for as long as the app was open.
