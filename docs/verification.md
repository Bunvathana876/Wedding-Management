# Sprint 9 verification · 17 December 2026

The [final local test record](sprint-9/verification.md) covers 41 passing integration tests, eight browser workflows and a full synthetic rehearsal. Use the [bilingual presenter guide](sprint-9/README.md) and [offline screenshots](sprint-9/Offline-demo.html) for the defense. Earlier results below refer to their respective builds.

# Sprint 7 verification · 17 December 2026

| Check | Observed result |
|---|---|
| Fresh installation | PostgreSQL 17 on a private Unix socket accepted migrations 001–008. Prisma validation and client generation, two seed runs, NestJS compilation and Next.js production build passed. |
| End-to-end regression | 39 of 39 Node tests and all seven Chrome workflows passed on isolated production builds. The final integration run went through the frontend proxy. No temporary accounts, bookings or audit rows remained. |
| Sprint 7 authorization | Profiles preserved Khmer text and rejected role or email changes. Customer, manager, administrator and anonymous requests verified role restrictions. Suspension revoked sessions and grants. Reactivation did not restore sessions. Operator promotion to ADMIN and MANAGER each revoked grants and sessions and wrote one audit record. |
| Recovery | Verified uniform acknowledgements, digest storage, 30-minute lifetime, rotation, expiry, weak input rejection, two competing uses with exactly one success, sign-in with the replacement password and removal of all previous sessions. Browser checks used private development mail and found no reset secret in HTTP request URLs. No external message was sent. |
| Reports and audit | Checked Phnom Penh midnight boundaries, empty ranges, a multi-category shop, exact service values after cancellation, restricted workload fields, booking audit order and exclusion of private details. PostgreSQL rejected an unknown locale, malformed digest and excessive reset lifetime. |
| Upgrade and restore | Rehearsed 007 to 008 on synthetic data. Verified a Khmer project, guest response, task, reservation, agreed price and linked expense. A custom-format PostgreSQL dump restored into a second empty database. Row counts and data checksums matched for all 27 tables. The booking audit trigger executed after restore and the reservation exclusion constraint was present. |
| Browser usability | Checked desktop 1320 px, tablet 768 px and mobile 375 px. Covered profile, language on login, owner progress, reporting, date filters, anonymous recovery, suspension, reactivation and audit search. Checked document language, a single page heading, named controls, associated field labels, keyboard focus order, Escape dismissal and overflow on the sampled screens. |
| Local performance | Ten concurrent clients, 300 measured reads, all HTTP 200 and within two seconds. The final sample had median 4 ms, p95 7 ms and maximum 12 ms. An earlier run had p95 9 ms. See the [study design and evidence](thesis-validation.md). |
| Docker Compose | Existing database upgraded from seven migrations to eight. Prisma reported current status. 39 tests and the Sprint 7 browser workflow passed. The pre-existing account’s identity, hash, role and status were unchanged. Three shops and 27 application tables remained. Test bookings, reset grants and audit entries were removed. Both language routes, account, recovery, reports, selected admin screens, API docs and health returned HTTP 200. |

These are local technical results. Human acceptance, native-language review, live email delivery, public HTTPS operation, a complete accessibility audit and hosted CI have no recorded pass. The [validation guide](thesis-validation.md) includes a bilingual review script.

# Sprint 6 verification · 17 December 2026

| Check | Local result |
|---|---|
| Clean PostgreSQL 17 installation | Applied migrations 001–007 to a dedicated cluster. Two seed runs, Prisma validation, client generation and both production builds passed. |
| Populated upgrade rehearsal | Created a separate database through migration 006. Added a Khmer guest, invitation digest, deadline, attendance timestamp, completed task and existing notification. After 007 all were intact, the reply source remained unknown and the task received medium priority and seven days of notice. Direct PostgreSQL updates rejected a five-day reminder and a revoked invitation retaining a digest. |
| Integration suite | 34 tests passed, including seven Sprint 6 tests. The suite ran against the isolated API and through the web proxy. |
| Guest privacy and concurrency | Verified minimal preview fields, hashed token storage, manual corrections, pending counts for historical undecided replies, duplicate answers, replacement, revocation, deletion, expiry, role separation, parent ownership and archival. A racing replacement invalidated the previous secret. An answer waiting for the wedding lock was rejected when the link expired during the wait. |
| Checklist and inbox | Verified invalid inputs, completion percentages, reopening, ordering and conflicting revisions. Tested upcoming, today, overdue, disabled reminders, persistent read state, clearing on completion and hiding on archival. Verified recipient isolation and customer and administrator booking notices. |
| Chrome via Playwright | All six browser workflows passed. Sprint 6 exercised 1320 px and 375 px layouts, independent owner and guest sessions, a language switch on the invitation, manual and guest answers, revocation, read actions, task progress, reminders and an overnight event. With the browser in Los Angeles, the timeline still showed Phnom Penh dates. The invitation secret was absent from observed HTTP request URLs. |
| Docker Compose | Upgraded the six-migration database to seven. Health returned OK, Prisma reported no pending migrations and the OpenAPI document listed the 11 new paths. The Sprint 6 browser workflow passed on port 3000. The final count showed the three existing shops and 27 application tables, with zero guests, tasks, invitations, notifications or temporary no-login test accounts remaining. |

A repeated Docker run exposed a cleanup race when one test file created a booking notice for another file’s temporary administrator. The interrupted catalog fixtures were identified and removed. The shared-database test command now runs files serially while retaining simultaneous requests inside the concurrency tests. All 34 tests passed on three consecutive Docker runs after the fix. The isolated proxy suite and all six browser workflows passed again.

The tests use synthetic data. The upgrade rehearsal covers the repository’s own migrations. It does not establish an import from the teacher’s archive. Hosted CI, a public HTTPS deployment, cross-device delivery and a native-speaker review of Khmer remain unverified. Guests receive links through a channel chosen by the owner. No external messages were sent.

# Sprint 5 verification · 17 December 2026

| Check | Observed result |
|---|---|
| Fresh PostgreSQL 17 | Applied migrations 001–006 and ran the seed twice. Prisma validation, client generation, API build and Next.js production build passed. |
| Populated upgrade rehearsal | A separate temporary database received SQL migrations 001–005 plus a confirmed reservation, an agreed price, a rejected and a pending cancellation, a budget, a Khmer category and a leap-day expense. After 006 the original records and amounts were intact. The expense link and unknown historical request timestamps stayed null. |
| Cancellation requests | Two simultaneous submissions created one pending request. The reservation blocked competing occupancy while pending and after rejection. A new request could follow rejection. The previous request ID could not decide the new request. Approval released the time, preserved the agreed price, recorded one cancellation transition and unlocked schedule editing. |
| Competing decisions | Concurrent approval and rejection returned one success and one conflict. The final booking status, reservation, history and audit record agreed. Fulfillment racing a cancellation request also allowed one winner. Completed bookings rejected cancellation. |
| Budget privacy and consistency | Anonymous, staff, cross-customer and mismatched project requests were denied. A category or booking from a different wedding was rejected even for the same owner. PostgreSQL rejected a cross-wedding expense link and a zero expense. The admin booking response omitted private receipt notes. Archived budgets stayed read-only. Two writes with the same revision produced one success and one conflict. |
| Totals | Tested zero budgets, duplicate category names, invalid amounts and dates, moving and deleting expenses, category removal protection, warnings and a one-cent overrun. Linked expenses were counted once. Approval removed the service from confirmed totals and retained the private expense. Fulfilled values were counted separately. |
| Chrome via Playwright | The five browser workflows passed on the local production builds. The Sprint 5 workflow used separate customer and administrator sessions at widths of 1320 and 375 px, switched between English and Khmer, added a linked deposit, tested warnings and editing, rejected a cancellation, resubmitted, approved and verified the preserved expense and both decisions. |
| Docker Compose | The existing five-migration stack upgraded to six. The three shops and 27 application tables remained. Health returned OK. The OpenAPI document included both cancellation paths and five budget paths. All 27 Node tests passed on both the isolated installation through the proxy and in the upgraded API container. The Sprint 5 browser workflow also passed on localhost:3000. No test bookings, budgets, expenses or cancellation requests remained. |

The checks used fictional records. No actual payments or refunds were processed. Hosted CI and native-speaker review of the Khmer copy are still pending.

# Sprint 4 verification · 17 December 2026

| Check | Observed result |
|---|---|
| Clean install | PostgreSQL 17 applied migrations 001–005 on an isolated cluster. Repeated language seeding, Prisma validation and generation, NestJS compilation and the Next.js production build passed. |
| HTTP and database tests | All 20 Node tests passed through the Next.js proxy, including eight booking tests. Anonymous, wrong-role and cross-owner requests were denied. Tests rejected hidden listings, invalid times, price overrides, extra fields, unverified offers and inactive resources. |
| Booking lifecycle | Requests can be rejected and retried, or withdrawn before confirmation. The normal deadline was 48 hours. A near-term offer expired at service start. Confirmed rows rejected direct cancellation and early fulfillment. A past confirmed fixture could be marked fulfilled. |
| Concurrent confirmation | Two customers accepted overlapping offers for one resource concurrently. One response was 200 and one was 409. Only one reservation remained. Two simultaneous submissions of the same request yielded one creation and one conflict. Repeating the same acceptance returned one confirmation and one history entry for that transition. |
| Availability and pricing | A manual block racing an acceptance had exactly one winner. An adjacent block succeeded. Staff could release a manual block but could not release a booking by its reservation ID. Changing the catalog price left the accepted quote intact and the price trigger rejected a direct overwrite. |
| Expiry | A due offer was recorded as expired exactly once and stopped protecting its event from schedule changes. A separate test held the booking lock until acceptance was waiting, then committed an expired deadline. The acceptance returned 409 with no reservation or confirmation history. |
| Chrome via Playwright | All four workflows passed, including registration, catalog and scheduling regressions. Separate admin and customer sessions requested a package, changed languages, verified availability, sent and accepted a quote, checked four history entries and created and removed a manual block. A 375 px phone and 1300 px desktop used the Los Angeles timezone and retained the intended 09:00–11:30 Phnom Penh interval. |
| Existing Compose stack | Before upgrade, the database had four applied migrations, three shops and no bookings. After deployment, five migrations were current, health returned OK, 27 application tables and three shops remained, and the API explorer listed 11 booking paths. The 20 tests and booking browser workflow passed against this stack. No test bookings remained. |

These are local results. Hosted CI and native-speaker review of Khmer remain pending. The shop verification step records the administrator’s attestation. No real shop was contacted and no money changed hands. The post-confirmation cancellation decision and budget remain in Sprint 5.

# Sprint 3 verification · 17 December 2026

| Check | Observed result |
|---|---|
| Fresh PostgreSQL 17 | Migrations 001–004 deployed, the seed ran and both production builds passed. PostgreSQL rejected blank partner names and equal or reversed event intervals. |
| Upgrade rehearsal | Applied 001–003 in a separate database and inserted a linked wedding, event and booking. After 004 the names, times and booking link were intact. The existing project had status PLANNING and revision zero. |
| API | A customer edited a name-only wedding, set a leap-day date, created multiple events, updated and removed events, and read the schedule in time order. Invalid dates, missing offsets and invalid ranges were rejected. A wedding date edit preserved existing event times. |
| Permissions | Anonymous access returned 401, staff access returned 403 and cross-owner and mismatched parent requests returned 404. Completed and archived plans rejected edits until reopened. |
| Concurrency | Two simultaneous edits using the same revision produced one success and one conflict. An event creation retry with a stale revision was rejected. |
| Booking protections | A test booking blocked changes to its event time, type and location, project date and archival. Cancelling the fixture allowed location editing and retained the event deletion restriction. |
| Browser | Chrome in the Los Angeles timezone showed the intended Phnom Penh times. The workflow tested a leap day, overlap warnings, adjacent events, an overnight reception, calendar filtering, Khmer month and weekday names, mobile editing, removal, completion, archival and restoration. Desktop width was 1360 px and phone width was 375 px. |
| Local results | All 12 Node tests and all three Playwright workflows passed. The upgraded Compose stack reported four migrations current, retained its three fictional shops, passed the 12 tests and passed the planner browser workflow at localhost:3000. The local API explorer contained both planning and catalog operations. |

Hosted GitHub Actions and native-speaker review of Khmer copy remain pending. Booking protections were exercised using database fixtures. Booking submission and verification are scheduled for Sprint 4.

# Sprint 2 verification · 17 December 2026

| Check | Observed result |
|---|---|
| Fresh PostgreSQL 17 | Migrations 001–003 deployed. Running the optional demo seed twice produced three shops and three packages. |
| Build and API | Prisma Client generation, NestJS compilation and Next.js production build passed. The public OpenAPI contract includes package search. |
| Access and consistency | Anonymous requests returned 401 for admin operations. Customer and manager requests returned 403. Duplicate categories, unexpected fields, foreign resources and invalid prices were rejected. A failed edit rolled back the first translation. |
| Directory | English and Khmer searches, exact decimal bounds, category, location, literal wildcards, stable pagination and combined keyword and price checks passed. Hidden listings and inactive dependencies were excluded. |
| Media and history | A valid PNG was served as WebP. A fake PNG and an unsafe URL were rejected. Deactivation blocked public photo access. A booking kept its assigned resource after package and shop deactivation. |
| Operator setup | Promoting a temporary customer invalidated existing sessions and recorded one audit entry. Retrying left the role and audit count stable. |
| Browser | Chrome created a category, shop, resource, package and photo via the admin editor. An anonymous visitor filtered results, switched languages, inspected inclusions and returned to the same query. Unpublishing the package hid the detail page. The 390 px directory and 375 px admin checks passed. |
| Docker Compose upgrade | The existing Sprint 1 database accepted migration 003. All seven Node tests passed in the API container. The proxy served both languages, both catalog views and the API explorer. The demo price filter returned two packages at or below USD 250. |
| Regression totals | Seven Node tests and two Playwright workflows passed locally, including the Sprint 1 customer flow. The hosted Actions workflow has yet to run. |

The sample directory uses fictional businesses, placeholder phone numbers and externally hosted illustrative photos. Native-speaker review of the Khmer text and the later booking lifecycle remain outstanding.

# Sprint 1 verification · 17 December 2026

| Check | Observed result |
|---|---|
| Fresh PostgreSQL 17 | Both migrations applied. Prisma introspected 27 application models. Repeated seed succeeded. |
| Prisma and production builds | Prisma schema validation and client generation passed. NestJS TypeScript compilation and the Next.js production build passed. |
| Live HTTP tests | Health, anonymous denial, registration, canonical duplicate email rejection, role injection rejection, bad password, HttpOnly and SameSite=Strict cookie attributes, token digest storage, cross-origin rejection, logout, expiry and suspension passed. |
| Permissions and ownership | Customer B could neither list nor retrieve customer A’s wedding. Admin and manager could read aggregate counts. Only admin could read the account count. Staff were denied private wedding access. |
| Database constraint tests | PostgreSQL rejected an unknown owner, a non-normalized email and an overlapping resource block. Adjacent half-open intervals succeeded. Other constraints are present in the applied SQL and were not individually exercised. |
| Throttling | Per-account limit and reopening after five minutes passed. |
| Browser | Chrome at 390 × 844 completed registration, login, Khmer-named wedding creation, language switching and logout. Khmer content remained visible after switching. No horizontal overflow was detected in that workspace view. |
| Local test totals | Four Node tests passed. One additional Playwright browser workflow passed. |

The browser and HTTP tests ran on production builds against an isolated database. CI is configured locally. A hosted GitHub Actions run requires pushing to a GitHub repository. No remote was configured. HTTPS cookie transport, production load, restore procedures and a human Khmer translation review are outstanding. Booking state transitions, concurrent offer acceptance, cancellations and RSVP behavior need feature-level tests when those modules are implemented. No legacy data was imported.

The final Docker Compose image also built and started successfully. Through the web proxy, /api/health returned 200 with status ok. Inside the packaged API, all four Node tests passed, the repeat seed succeeded and Prisma reported both migrations up to date.
