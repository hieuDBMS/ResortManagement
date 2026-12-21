# Holiday themes

Decoration for holidays (FR-M07, [ADR 0018](../../docs/adr/0018-holiday-themes.md)).

```text
festive/
├── registry.ts     # the list of themes, with their dates
├── festive.css     # sizes of the decorated places; imports the CSS of each theme
├── core/           # which theme is on: calendar, the user's choice
├── components/     # places in the app, the menu, and Falling (snow, petals, ...)
├── music/          # the player
└── themes/
    └── christmas/  # one theme: christmas.css and its art
```

## Change the dates

Edit `seasons` in `registry.ts`. `12-01` holds every year. Lunar holidays need the year:
`{ from: "2027-01-30", to: "2027-02-12" }`, one entry per year.

## Add a theme

1. Copy `themes/christmas` to `themes/<id>` and rename the CSS file to `<id>.css`.
2. In the CSS, change `christmas` to `<id>` and set the colours. Keep everything
   inside `@media screen`, and leave `--status-*`, `--chart-*` and `--destructive` alone.
3. In `index.ts`, export a `FestiveArt`. Every part is optional except `greeting`:

   | Part | Where |
   |------|-------|
   | `Trim` | below the header, 14 px high |
   | `Brand` | on the logo |
   | `Scene` | the overview and the sign-in page |
   | `Page` | behind the cards of every screen |
   | `songs` | the "Nghe nhạc" button and the menu |
   | `videos` | the menu; opens a small YouTube window |

4. Add it to `registry.ts` and its CSS to `festive.css`.
5. Run `npx vitest run src/festive`: it checks every theme and its music files.

Animate only `transform` and `opacity`, and only inside
`prefers-reduced-motion: no-preference`. `Falling` and `festive-twinkle` do both.

## Add music

Put the MP3 in `public/festive/<id>/` and add it to `songs` with where it is from and why it
may be used. The recording needs a licence too, not only the melody: an old carol
played by an orchestra today is under copyright. Good sources are the
[United States Air Force bands](https://www.music.af.mil/Multimedia/Music/Public-Domain-Music/)
(public domain) and Wikimedia Commons. Keep files under about 7 MB.

A song under copyright, such as "Last Christmas", goes into `videos` with the id of its owner's
own YouTube video, never into the app. Playing music for guests may need a licence
for public performance.
