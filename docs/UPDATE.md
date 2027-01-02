# Wedding Management updates

[Back to the README](../README.md) · [Verification](#verification) · [Five upgrades](#five-upgrades)

## 29 December 2026

## Five upgrades

The planner now supports these workflows in English and Khmer. For an existing database, follow the [upgrade instructions](../README.md#upgrade-an-existing-installation) to apply migrations 009–011.

| Change | How to use it |
| --- | --- |
| [Dependency fixes](https://github.com/Bunvathana876/Wedding-Management/commit/696c4fb) | Run `npm ci` from the lockfile. Both the full audit and the production-only audit reported zero vulnerabilities on 29 December. |
| [Guest seating](https://github.com/Bunvathana876/Wedding-Management/commit/fc4c6ce) | Open **Guests & RSVP → Seating plan**. Add tables, seat attending guests and print their table names. Full tables reject additional guests. A changed RSVP releases the seat if the guest is no longer attending. |
| [Vendor comparison](https://github.com/Bunvathana876/Wedding-Management/commit/e0e5caa) | Choose **Compare** on up to three service packages. Prices, locations and inclusions stay side by side as you filter or switch languages. |
| [Payment tracker](https://github.com/Bunvathana876/Wedding-Management/commit/848a43a) | In **Budget & expenses**, link a payment to its booking and mark deposits. Earlier expenses stay in spending. Edit an existing record to mark a deposit without counting it twice. |
| [Shared planning](https://github.com/Bunvathana876/Wedding-Management/commit/a50426f) | [Invite one partner](../README.md#share-a-checklist) to view the timeline and checklist or edit tasks. Send the single-use code privately. It expires after seven days. Revoking access leaves the tasks in place. |

The lockfile keeps Prisma 6.19.0 and pins two dependencies under `@prisma/config`. The fixes address [deepmerge-ts](https://github.com/advisories/GHSA-ggr8-5vv4-36mx) with 8.0.0 and [two](https://github.com/advisories/GHSA-38f7-945m-qr2g) [Effect advisories](https://github.com/advisories/GHSA-7589-6fvf-x4pw) with 3.22.1. Recheck both overrides when upgrading Prisma.

## Wedding-day tools

### Find guests who still need an invitation

Open **Guests & RSVP**, select **Pending**, then choose **No active link**. The results include guests who have not replied and whose links are missing, expired or revoked. Narrow the results by name or email. **Clear filters** restores the full guest list.

### Print a check-in list

1. Select **Clear filters** if you have been searching for individual guests.
2. Choose **Attending** to list confirmed guests, or leave all guests visible.
3. Check the displayed count, then select **Print check-in list** (បោះពុម្ពបញ្ជីវត្តមាន). Choose a printer or save a PDF.

The sheet includes the wedding name, date when available, guest names, table assignments, RSVP answers and blank arrival boxes. It excludes email addresses and invitation links. Keep the sheet private. Marking a box on paper does not update the app.

### Export a wedding schedule

Open **Wedding plan** and select **Export schedule** (នាំចេញកាលវិភាគ) to download all events. For a single day, select its date on the calendar and choose **Export this day**. Only dates with visible events offer an export.

Import the downloaded `.ics` file into your calendar. It includes event names, start and end times, and event locations when provided. Descriptions and private planning notes stay out of the file. Overnight events keep their full duration. The file is a snapshot, so download a fresh copy after schedule changes.

### Earlier changes on GitHub

| Commit | Change |
| --- | --- |
| [88de11f](https://github.com/Bunvathana876/Wedding-Management/commit/88de11f) | Invitation filters and printable check-in sheets |
| [cf862b9](https://github.com/Bunvathana876/Wedding-Management/commit/cf862b9) | Full-schedule and single-day calendar downloads |
| [cd3028e](https://github.com/Bunvathana876/Wedding-Management/commit/cd3028e) | Responsive and accessibility checks in GitHub Actions |

## Verification

Local results for all five upgrades are below. See the [GitHub Actions run for a50426f](https://github.com/Bunvathana876/Wedding-Management/actions/runs/52492568971) for the Linux checks.

| Check | Recorded result |
| --- | --- |
| Production build | Passed |
| Automated tests | 44 passed |
| Browser workflows | 8 passed |
| Responsive layouts | 432 checks across 24 page states, 2 languages and 9 widths |
| Accessibility | 96 automated scans with no violations reported |

The [restore test](../tests/restore-check.mjs) upgraded a populated database from 007 to 011 and compared all 29 application tables after restore. It also verified the booking audit trigger and the reservation exclusion constraint.

An earlier local print test used 120 sample guests. Each guest appeared once in both languages. The English PDF had six pages and the Khmer PDF had seven. Both repeated the column headings and excluded sample emails and private notes.

See [how to run the checks](../README.md#verify). Automated scans cover selected accessibility rules. Manual keyboard, screen-reader and real-device testing remain useful before a release.

## Sprint 14–16 upgrade and recovery

1. Back up the intended database and test a restore on a separate server. Keep the backup outside the repository. Stop application writes before upgrading.
2. Keep the previous application build. Install the locked dependencies, rebuild for the intended API address and deploy migrations 012–016 with `npm run migrate`. Use `npm run seed` for language rows on a fresh database. Do not reset an existing installation.
3. Check the API, a private invitation, a confirmed booking and the seating plan before reopening writes.
4. If the release fails, preserve the latest data in a second backup. The previous build can start against the additive schema. Keep it read-only until the updated version is repaired. Older code does not enforce arrival protections or revoke passes. Never overwrite newer guest records with the original backup.

On an isolated migrated database with language rows, the Sprint 13 API at `8d281c7` passed its ten coordination tests. This check does not establish write compatibility with active check-ins.
