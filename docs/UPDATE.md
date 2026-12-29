# Wedding Management updates

[Back to the README](../README.md) · [Verification](#verification) · [Proposed roadmap](#proposed-roadmap)

## 29 December 2026

The latest release adds wedding-day tools in English and Khmer. It uses the existing guest and event records, so no new database migration is required.

### Find guests who still need an invitation

Open **Guests & RSVP**, select **Pending**, then choose **No active link**. The results include guests who have not replied and whose links are missing, expired or revoked. Narrow the results by name or email. **Clear filters** restores the full guest list.

### Print a check-in list

1. Select **Clear filters** if you have been searching for individual guests.
2. Choose **Attending** to list confirmed guests, or leave all guests visible.
3. Check the displayed count, then select **Print check-in list** (បោះពុម្ពបញ្ជីវត្តមាន). Choose a printer or save a PDF.

The sheet includes the wedding name, date when available, guest names, RSVP answers and blank arrival boxes. It excludes email addresses and invitation links. Keep the sheet private. Marking a box on paper does not update the app.

### Export a wedding schedule

Open **Wedding plan** and select **Export schedule** (នាំចេញកាលវិភាគ) to download all events. For a single day, select its date on the calendar and choose **Export this day**. Only dates with visible events offer an export.

Import the downloaded `.ics` file into your calendar. It includes event names, start and end times, and event locations when provided. Descriptions and private planning notes stay out of the file. Overnight events keep their full duration. The file is a snapshot, so download a fresh copy after schedule changes.

### Changes on GitHub

| Commit | Change |
| --- | --- |
| [88de11f](https://github.com/Bunvathana876/Wedding-Management/commit/88de11f) | Invitation filters and printable check-in sheets |
| [cf862b9](https://github.com/Bunvathana876/Wedding-Management/commit/cf862b9) | Full-schedule and single-day calendar downloads |
| [cd3028e](https://github.com/Bunvathana876/Wedding-Management/commit/cd3028e) | Responsive and accessibility checks in GitHub Actions |

## Verification

The [GitHub Actions run for cd3028e](https://github.com/Bunvathana876/Wedding-Management/actions/runs/52486694486) passed on 29 December 2026.

| Check | Recorded result |
| --- | --- |
| Production build | Passed |
| Automated tests | 41 passed |
| Browser workflows | 8 passed |
| Responsive layouts | 432 checks across 24 page states, 2 languages and 9 widths |
| Accessibility | 96 automated scans with no violations reported |

A separate local print test used 120 sample guests. Each guest appeared once in both languages. The English PDF had six pages and the Khmer PDF had seven. Both repeated the column headings and excluded sample emails and private notes.

See [how to run the checks](../README.md#verify). Automated scans cover selected accessibility rules. Manual keyboard, screen-reader and real-device testing remain useful before a release.

## Proposed roadmap

These items are proposals for future work. The order reflects the dependency audit and the planning needs of couples.

| Priority | Proposed update | First milestone |
| --- | --- | --- |
| 1 | Prisma dependency maintenance | Resolve the four high-severity findings reported by `npm audit` in the Prisma dependency tree. Test the major upgrade on an isolated database and verify migrations and booking workflows before rollout. |
| 2 | Seating planner | Assign attending guests to tables and flag seats over capacity. |
| 3 | Service comparison | Compare selected packages by location, advertised price and included services. |
| 4 | Payment tracking | Show deposits and outstanding balances alongside the existing budget and expense totals. |
| 5 | Shared wedding planning | Let the owner invite a partner, choose permissions and revoke access. |

The audit on 29 December found no compatible automatic fix. npm proposed a major Prisma upgrade. This release keeps the existing Prisma version.
