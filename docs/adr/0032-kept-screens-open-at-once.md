# 0032. A kept screen opens at once, a new one shows its frame, and nothing waits in between

- Status: accepted
- Date: 2026-12-31

## Context

After the new look (ADR 0031) the owner found that the menu and changing screens stutter, and that a reload or another
part of the app renders badly. Measured on a phone four times slower than the computer, with the holiday theme of the
season on:

- Opening the menu held the device for 360 ms and closing it for 330 ms. Radix sets `pointer-events: none` and the
  width of the scroll bar on `<body>`. Both are handed down, so the look of some 2100 elements was worked out again.
- A screen that the browser still had took 390 to 670 ms to show, up to twice as long as before the new look: it faded
  in as a whole, its figures and columns moved again, and the marks changed colour while React was busy.
- A new screen went through five or six pictures: an empty page, grey boxes on no card, cards, figures that faded in.
- The browser kept a screen for one minute. After that, going back to it was as slow as the first time.

ADR 0031 had said that changing screens is as fast as before. That was measured without the holiday theme and as time
of the processor only, not as what is on the screen.

## Decision

1. **Mark first, then the work.** A tapped link of the menu or the bar is marked in the same moment (`useChosen`,
   React's `useOptimistic`), and so is a part of the report (`useChoosePart`: the mark, the part, then the address,
   each with a picture of its own). Colours of navigation change without a transition.
2. **A screen is simply there.** No fade of a whole screen, no movement of a period or of figures on arrival. Figures
   settle in only when somebody changed them on the open screen (`useSettle`).
3. **What a tap will show is ready.** The phone's menu is built when the device is idle and only slides in
   (`ReadySheet`); parts of the report that are not on screen, and rows after the twentieth, follow when the device is
   idle too (`useWhenIdle`). Printing brings them at once.
4. **A kept screen lives for five minutes and is refreshed behind.** It opens at once. Is it older than a minute, and
   somebody stays on it for two seconds, `Arrivals` asks `LiveStatus` to load it again while its figures stay
   (`src/lib/freshness.ts` knows the age, as Next.js does not tell it). What the user saves still drops every copy.
5. **The first picture is the whole frame.** Placeholders are drawn as the cards and controls that they stand for
   (`PanelSkeleton`, `ControlSkeleton`, `TabsSkeleton`), at once and without fading in, and stand where the content
   will. After a reload the old picture stays until that frame is complete (`<link rel="expect">` in the console's
   layout), so there is no empty page in between.
6. **Nothing on `<body>` is handed down.** `globals.css` holds back both of Radix's properties and puts a layer under
   an open menu that catches taps beside it. Variants that look for something inside a big part start from a class
   (`loading:`, `no-access:`), never from `group-has-*`.
7. **One glass.** Only the bar at the bottom of a phone blurs. See the change in ADR 0031.

Rejected:

- **Loading the data of all tabs ahead**: the report costs the server 330 to 380 ms of processor time and the overview
  290 ms. The free plans have none to spare (ADR 0013).
- **`content-visibility`** for long lists: some 10 ms gained, and Safari then jumps while scrolling.
- **View transitions**: see ADR 0031.

## Consequences

- On the slow phone the menu opens within 60 ms and closes as fast (360 and 330 before). The kept report shows after
  300 to 400 ms, before after 570 to 670; the first visit of a list shows its frame after 280 ms instead of 510. The
  mark is there after 25 to 45 ms.
- A change by somebody else shows on a kept screen after two seconds instead of on the next visit; on a screen
  that nobody stays on, not at all. A refresh empties the browser's copies of all screens, so the next one shows its frame
  first.
- A new screen needs a placeholder made of the same cards and controls. Compare both in the browser: the first card must
  stand at the same height in both.
- Measure changes to the frame, menus or movements with the holiday theme on, a real graphics chip, and a film of what
  is on the screen; processor time alone hides the stutter.
