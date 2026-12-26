# 0028. Receipts are read over Google Drive, and twice

- Status: accepted
- Date: 2026-12-26

## Context

Reading a receipt (FR-F08) took 21 seconds on the website for a photo of 0.4 MB: about 8 on the way to our
server, 8 to find out which way up the photo was, and 4 to read it. The way to our server is slow from the
resort whatever the page, and takes longer still for a larger photo, while Google takes 0.9 MB in 2 seconds
(ADR 0026). The manager asked for speed, but not at the price of a wrong figure.

## Decision

1. **The photo travels over the owner's Drive.** The browser asks `/finance/scan/start` for an address, puts
   the photo there as it is, and sends only its id to `/finance/scan`. The server takes the same bytes from
   Drive, reads them and deletes the file for good. The file has a mark of its own (`use: scan`): a kept
   photo can neither be read nor deleted this way. What a closed app leaves behind is deleted after an hour.
2. **The address is asked for when the camera or the list of photos is opened**, so nobody waits for it. An
   address that is not used leaves nothing on Drive.
3. **Any failure on that way falls back to the old one**, with the time that is left of the 55 seconds. After
   a failure the old way is used for two minutes.
4. **Both models read every photo at the same time**, and the readings are compared. A reading *proves itself*
   when every quantity × price is its line's total and the lines add up to what was paid; one line of one
   piece does not count, since it shows one figure three times. A reading that proves itself wins. What
   nothing proves, and the two read differently, is shown with both values.
5. **One photo is read while its direction is still being asked.** The reading counts only when the photo
   needed no turning. The time saved pays for the second reading.

Rejected:

- **A smaller photo**: faster, but handwriting was misread more often (ADR 0004).
- **The Gemini Files API** for the way to Google: our server needs the bytes to turn the photo, and an address
  there would need the API key of the project.
- **Asking the second model only when figures do not add up**: a wrong date never shows in the sums, and the
  second request would start after the first answer.
- **A second reading by the same model**: it tends to repeat its own mistake and uses up one quota.

## Consequences

Measured with the app's own code, a real supplier invoice and four invented bills with known figures (a
tilted, a sideways and a blurred print, and one in a handwriting font):

| | Result |
|---|---|
| Both models, every bill | every date, quantity, price and total right |
| `gemini-3.1-flash-lite` | 2.0 to 2.9 s per reading |
| `gemini-3.5-flash-lite` | 4.0 to 5.6 s per reading |
| Direction and both readings together | 4.0 to 6.0 s upright, 6.3 s turned |
| The same invoice on the website | 21.0 s before; 9.7, 8.8 and 9.9 s after, of which 2.6 to 4.0 s for both readings |

- The sample is small, and no reading of a photo is ever certain. The second reading makes a silent mistake
  much less likely; the manager's look at the form stays the last check.
- Per upright photo, `gemini-3.1-flash-lite` gets two requests and `gemini-3.5-flash-lite` one; a photo that
  had to be turned costs one more each. When a quota is used up, the other model reads alone and what does
  not prove itself is said to be unchecked.
- Reading now needs Drive to be quick, but not to work.
