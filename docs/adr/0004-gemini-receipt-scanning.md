# 0004. Read receipts with Gemini

- Status: accepted
- Date: 2026-12-18

## Context

Receipt scanning (FR-F08) was first built on the Claude API. The project
owner has a Gemini API key and asked to use it instead. Real receipts also
carry handwriting that changes the printed bill, such as a discount or
"CK" (bank transfer).

On 2026-12-18, with the project's free-tier key, `gemini-3.5-flash-lite`
read a sample bill correctly in about two seconds. `gemini-4-hydrogen` and
the larger Flash models accepted requests but did not answer within 75 s.

## Decision

1. Call the Gemini Interactions API with `fetch`, without an SDK, using
   structured JSON output and `store: false`.
2. Default to `gemini-3.5-flash-lite`; `GEMINI_MODEL` selects another one.
3. Handwriting wins over print. The model returns the printed total, the
   notes and the amount paid separately; `scan.ts` adds the discount line
   and the warnings, so the manager always sees why the numbers differ.

## Consequences

- One dependency less; request and response shapes are ours to maintain.
- Receipts are sent to Google. The free tier has low quotas and its terms on
  data use should be reviewed before production use; a paid tier may suit.
- Changing the model needs only an environment variable and a restart.

## Update 2026-12-18: fewer requests (FR-F13)

Measured with the app's own prompt on four synthetic receipts (tilted,
blurred, handwritten notes). The sample is small, so repeat it with real
photos before changing these settings.

| Setting | Input tokens per receipt | Result |
|---------|--------------------------|--------|
| Full resolution, one per request | about 1,950 | all printed totals correct; a "3tr1" written over print misread 1 time in 6 |
| Full resolution, three per request | about 1,390 | 21 of 21 amounts correct; one date swapped before the date fix, none in 12 after it |
| Medium resolution | about 1,290 | the same "3tr1" misread 2 times in 4 |
| `thinking_level: low` | unchanged | no thinking tokens used, no gain |

- Requests per day run out first on the free tier, so photos are grouped by
  three. The resolution stays full.
- The model copies the date as printed and `scan.ts` converts it, instead of
  the model converting it.
- No setting reads handwriting perfectly, so `scan.ts` warns when a handwritten
  discount does not fit the amount paid.

## Update 2026-12-18: several receipts in one photo (FR-F14)

Every answer is now a list of receipts, each with its file number, so one
photo still costs one request whatever it shows. Measured with the app's own
code at 2000 px: a real photo of three income receipts and a synthetic one of
four expense receipts, upright, turned and up to three photos per request.
All receipts were found with the right number, date and amount. The note
"16 tây đã cọc 875" was often misspelt but always kept "đã cọc".

## Update 2026-12-18: upright photos and a second model (FR-F19)

Measured with a real sideways page of the purchase book (9 items) and one
synthetic bill, on a day when `gemini-3.5-flash-lite` was often overloaded.
The sample is small.

| Setting | Result |
|---------|--------|
| Sideways photo, as before | wrong in all 4 readings that answered: "Hốt rác" read as "Hột vịt", amounts on the wrong rows, once an invented "CK" |
| Same photo turned upright | every amount right, with both models |
| Three directions in the reading request | amounts right, names worse and slower |
| Four small copies on one sheet, "which is upright?" | right when asked per photo; often wrong with two photos in one request |
| Lines as short strings | about 280 output tokens instead of 750 |
| `gemini-3.5-flash-lite` | 2.7 to 13 s, about one request in four refused with 503 |
| `gemini-3.1-flash-lite` | usually 1.5 to 3.6 s, once 9.9 s; no 503 |

- For expenses, each photo is turned upright first, then read by
  `gemini-3.1-flash-lite`. Final code, nine runs: all amounts
  right; 2.8 to 5.1 s for one photo, 6.3 s for two, and once 11 s when both
  models were slow. The name "Tiền gửi cá test mẫu" often lost "cá".
- Each model has its own quota and stands in for the other when that one
  refuses or is slow. This costs one small request more per photo.
- Incomes keep `gemini-3.5-flash-lite` and are not turned: they were not
  measured here.
- `sharp` is now a direct dependency (Next.js already installed it).

## Update 2026-12-19: a day on several pages (FR-F22)

Measured with two real photos of one day (14 and 11 items, 26.082.000 ₫). The
second page has no date, but the next sheet shows beside it with 9/12 and 10/12.

| Setting | Result |
|---------|--------|
| As before | the second page became two days, 9/12 and 10/12; the model added up the first page wrongly (16.905.000 instead of 17.475.000) |
| Told to ignore dates of other sheets | still 9/12 in every run of `gemini-3.1-flash-lite` |
| Also asked on which side of the items the date is | the date beside the page was marked as such, or left out, in every run |

- The model therefore describes what it sees and `scan-pages.ts` decides. In
  the 23 runs after this change, with both models and both orders, the two pages
  always became one expense of 8/12. Amounts were
  misread in 5 runs: the check against the written total reported four, and one
  missed both the total line and a price. Items without a price now give a
  warning of their own.
- A real page of 16/12 without its date column, next to 17/12, showed that "no
  date" alone is not enough: the date beside a page rules out that day.

## Update 2026-12-24: photos of incomes are turned too (FR-F25)

The dishes of an income are now kept with their prices, so their names matter. Measured with the
owner's photo of three printed restaurant bills lying sideways (18 lines), once per setting.

| Setting | Quantities, prices, amounts, dates, "CK" / "TM" | Names | Time |
|---------|------------------------------------------------|-------|------|
| Sideways photo, as before | all right | 5 of 18 wrong: accents ("Canh gà chiên" for "Cánh gà chiên"), and the second line of a name lost | 6.5 to 7 s |
| Turned upright first, whole names asked for | all right | 1 of 18 wrong ("sả tế" for "sa tế") | 10.8 s |

- Photos of incomes are turned upright like those of expenses, for one small request more.
- The form puts the accents of a dish right that is known at the same price, from the menu or an
  earlier income (`withKnownNames`). That corrected the last name.
