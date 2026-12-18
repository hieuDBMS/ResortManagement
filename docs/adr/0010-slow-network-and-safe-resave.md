# 0010. Slow networks: limits, drafts and saving again safely

- Status: accepted
- Date: 2026-12-18
- Builds on: [ADR 0008](0008-fewer-and-hedged-supabase-reads.md),
  [ADR 0009](0009-fresh-and-offline-safe-screens.md)

## Context

ADR 0009 covered a lost network. A slow or half-dead one still left gaps:

- A read that never got an answer kept a screen on its placeholders for minutes.
- After a save without an answer, nobody could tell whether it was recorded.
  The manager had to check the list by hand before saving again.
- Phones close a background tab, for example while the camera is open. What was
  typed was gone.
- Opening a page without a network showed the browser's error page.
- If Supabase did not answer while the session was checked, the user was sent to
  the sign-in page.

## Decision

- **Every read ends.** `hedged()` gives up after 10 s (`READ_LIMIT_MS`), both
  copies included. The part then says so and offers "Thử lại". Writes have no
  limit there, because giving up on one does not undo it.
- **Waiting is explained.** `Loading` shows "Mạng chậm, vẫn đang tải..." after 5 s
  with CSS only, as JavaScript may not have arrived yet. A save says so after 6 s.
- **Saving again is safe.** The form of a new record chooses its id
  (`request_id`) and the database's primary key refuses a second copy.
  `insertOnce` then compares the saved record with the form: equal counts as
  saved, different tells the manager to edit the saved one. No migration needed.
- **Drafts.** A new income or expense is kept in `sessionStorage` with its
  request id, and offered when the form opens again. It is removed after a
  save, when refused, after 12 hours and on the sign-in page. Photos are not kept.
- **Offline page.** `public/sw.js` only answers a failed page load with
  `public/offline.html`. It caches no screen and no figures.
- **No answer is not signed out.** The proxy and `getCurrentUser()` tell a failed
  check from a missing session.
- `LiveStatus` also notices a server that is silent while the Wi-Fi is up, and
  checks again after 5 s, 10 s, up to a minute.
- The phone menu closes when the new screen is there, not on the click.
- Screens are not loaded ahead on a connection the browser calls 3G or slower.

Rejected:

- Showing cached figures offline: old money figures could be taken for current
  ones, and they would stay on shared devices.
- Sending a save again automatically: now safe for new records, but the manager
  should see what happens to money. `experimental.useOffline` stays off.

## Consequences

- A query that really needs more than 10 s fails; make it faster or split it.
- Change `CACHE` in `sw.js` when `offline.html` changes. To remove the service
  worker, publish an `sw.js` that calls `registration.unregister()`; deleting
  the file is not enough for browsers that already have it.
