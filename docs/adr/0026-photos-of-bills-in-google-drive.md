# 0026. Photos of bills in the owner's Google Drive

- Status: accepted
- Date: 2026-12-26
- Builds on: [ADR 0010](0010-slow-network-and-safe-resave.md),
  [ADR 0013](0013-fit-the-free-plans.md), [ADR 0014](0014-stock-ledger.md)

## Context

The app read a photo of a bill, filled a form and threw the photo away. The owner wants to look at the bill
again, from the report too (FR-F26). Supabase Free holds 1 GB of files in all, so the owner asked for the
photos to go to their own Google Drive.

## Decision

- **The server writes to the owner's Drive with a refresh token of the owner.** `src/lib/drive/drive.ts` is
  the only file that talks to Google. The three values (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
  `GOOGLE_DRIVE_REFRESH_TOKEN`) are written by `npm run drive:connect`, which the owner runs once.
- **Scope `drive.file`**: the app sees only the files that it made. Everything else in the Drive stays closed.
- **Files are named for a person who opens Drive**: "Hóa đơn Retreat Tây Ninh / 2026-12 / 2026-12-26 Chi ...".
  The app finds its folders by a property of its own, so they may be renamed or moved.
- **The database holds which photo belongs to what** (`receipt_files`, `receipt_links`), never the photo. One
  photo can belong to several records: three bills in one picture, one bill with two income sources, a goods
  receipt with its expense. A database trigger moves the photos of an edited stock document to its new version.
- **A photo is shown through the app** (`/finance/receipts/<id>`), after the same check as the figures. No file
  is shared by a link, and nobody needs access to the Drive.
- **The browser puts a photo on Drive by itself** (added in the evening of 2026-12-26). At first the photo went
  to our server, which passed it on. From the resort the way to Vercel is slow, whatever the page: 26 seconds
  for a photo of 0.9 MB, against 2 seconds to Google. Now `/finance/receipts/start` checks the record and asks
  Google for an address that takes this one file, the browser sends the bytes there, and
  `/finance/receipts/done` looks at what arrived (its mark and its first bytes) before it is written down. The
  address is good for one file of the size that was said, and gives no other access to the Drive. A file
  carries the id of its photo, so one whose answer was lost is found again instead of sent twice. The way
  through our server stays, for a network that lets nobody reach Google.
- **Photos leave the phone after the record is saved.** `src/lib/receipts/outbox.ts` keeps them in IndexedDB,
  sends them one by one, from one window of the app at a time, and tries again by itself. Saving money never
  waits for a photo and never fails because of one. Sending twice is harmless: the phone chooses the id of the
  photo.
- **A deleted record puts its photos into the bin of Drive**, where they stay for 30 days, unless another
  record still uses them.

Rejected:

- **The token of the owner in the browser**: the browser could send the photo with it as well, but whoever
  has it can read and delete every photo.
- **Smaller photos**: a bill must stay readable, and the way through our server would still take 10 seconds.
- **A service account**: it has no storage of its own, and a personal Drive cannot give it any.
- **A folder shared by link**: whoever gets the link sees every bill.
- **Supabase Storage**: no room on the free plan. The small pictures of the menu stay there (ADR 0021).
- **Uploading while the form is open**: a receipt that is skipped or closed would leave files behind.

## Consequences

- Photos count against the storage of the owner's Google account (15 GB when nothing is paid). They are made
  smaller on the phone first (2000 px, at most 4 MB), so this is room for many thousands of bills.
- An ordinary Google project in "Testing" drops the token after 7 days. The project must be made in
  **Personal mode**, which has no such limit and allows only its owner (see
  [deployment.md](../deployment.md)). The token also ends after 6 months without use, or when the owner
  takes the access away: photos then wait on the phones, and the app says what to do.
- Without the three values the app works as before and says that no photo is kept.
- A photo waits only on the phone that took it. Clearing the data of the browser before it is sent loses it.
- Every photo shown passes through a function of Vercel. It is kept in the browser for a day to spare that.
