# Wedding Management · V3.0 baseline through Sprint 7

The team has four members and three to four months. V3.0 is the product baseline. The current increment covers identity, language selection, a public shop and service directory, administrator catalog management, private wedding projects, service bookings, cancellation review, budgeting, expense tracking, guest invitations, checklists, timelines, reminders, account recovery, customer controls, audit logs and reporting. A customer can register, sign in, manage several projects, update couple details, schedule ceremonies and archive completed plans. Every protected read checks the current account and session in PostgreSQL.

## Confirmed requirements and acceptance boundaries

| Area | Rule | Delivery |
|---|---|---|
| Planning | Couples manage their weddings. A customer may access only their own projects. Administrators and managers do not inherit guest or budget access. | Owner-scoped project editing, dates, calendar, ceremony scheduling, completion and archival delivered. |
| Shops and services | Administrators manage and publish the catalog. Shops communicate with administrators outside the app. | Admin editing, publication, resource eligibility, media, public search and filters delivered. |
| Booking | Customer requests a package for an event. An administrator checks availability with the shop and offers a price. Customer acceptance rechecks availability. | Requests, verification, offers, atomic confirmation, history, expiry, rejection, manual blocks and fulfillment delivered. |
| Cancellation | The customer may cancel before confirmation. After confirmation the customer requests cancellation. The slot stays occupied until an administrator approves. Rejection preserves the reservation. | Direct withdrawal and administrator review delivered. The approved cancellation and resource release are atomic. |
| Money | Customers pay shops directly. The system records agreed prices and personal expenses separately. Platform monetization, payment collection, settlement and commissions are excluded. | Owner-only categories, expenses, remaining funds, warnings and separate service value totals delivered. |
| Guests | Customers maintain their own guest list. A guest uses an individual invitation to respond without signing in. | Individual expiring links, replacement, revocation, manual corrections and attendance counts delivered. |
| Checklist | Owners manage tasks and can review deadlines alongside ceremonies. | Priorities, progress, date groups, completion, reopening and reminder settings delivered. |
| Notifications | Each recipient reads and marks their own notices. | In-app reminders, guest replies and booking updates for customers. New booking and cancellation requests for administrators. |
| Languages | Core navigation, forms and messages support Khmer and English. User-entered names retain their spelling. | Language routes and dictionaries cover the current screens. Human language review pending. |
| Staff | Admin handles operational work. Manager reads aggregate reports. | Catalog writes, previews, booking verification, price offers and manual blocks require ADMIN. Suspension, customer search and audit history also require ADMIN. Managers retain read-only aggregate reporting access. |

## Provisional decisions for team and teacher review

| Decision | Current assumption | If revised |
|---|---|---|
| Currency | USD, decimal with two fractional digits. | Add currency to price snapshots and define reporting conversions before supporting additional currencies. |
| Offer duration | 48 hours after the administrator issues an offer or the scheduled start, whichever is earlier. | Preserve existing offer deadlines when changing the duration. |
| Resource assignment | One eligible resource from the same shop per booking. Offers do not reserve a slot. | Multiple-resource bookings require an assignment table and atomic acquisition of all slots. |
| Calendar | Use Phnom Penh time (UTC+7), date-only wedding dates and half-open event intervals. | A change of timezone policy must preserve stored instants and local wedding dates. |
| Planning ownership | One account owns each wedding, one account can own several weddings. | Shared editing requires membership and invitation policies. |
| RSVP | One person per invitation. Suggest 18:00 Phnom Penh time the day before the wedding if still in the future, otherwise 30 days from now. Owners select the actual deadline and share privately. | Household replies need a revised guest model. A different default need only affect new links. |
| Tasks | Medium priority and a seven-day reminder by default. The checklist calls the next seven days upcoming, regardless of individual reminder settings. | Adjust default settings separately from existing tasks. |
| Delivery | Refresh the in-app inbox on open, on return and every minute while visible. | Email, SMS or push delivery would need opt-in, a delivery service and retry controls. |
| Recovery | One current, single-use 30-minute token. Three requests per normalized address per five minutes per API instance. | Revisit delivery guarantees and shared throttling before running multiple instances. |
| Reports | Last 30 calendar days by default, up to 366 inclusive days by request date in Phnom Penh. Top ten shops and current shop categories. | Exact service-category attribution needs a category on each package or an explicit booking snapshot. |
| Identity | Email is case-normalized. Session lifetime seven days. Password length 12–128 characters. Khmer is the initial route. | Adjust independently of the confirmed booking rules. |

## Sprint 2 acceptance rules

| Reference | Implemented behavior |
|---|---|
| FR-S01–S08 | Administrators maintain categories, shop translations, contact details, photo uploads, video links and publication. A shop can belong to several categories. |
| FR-P01–P04 | Administrators manage translated service packages, prices and links to active resources owned by the same shop. |
| FR-P05–P08 | Visitors and authenticated customers browse shop and package details, search both languages and combine category, location and price filters. |
| FR-L01–L05 | Users can change language while preserving the current search and detail page. Catalog editors enter both translations. |

Provisional catalog defaults require at least one active category per public shop and one eligible active resource per public package. Resource names stay internal. The shop supplies category membership for package filters. A shop can publish its profile before publishing its first package. Queries with price bounds require a matching package. Search includes translated names, descriptions and package inclusions. Direct media links currently support Unsplash photos and YouTube watch URLs.

## Sprint 3 acceptance rules

| Reference | Implemented behavior |
|---|---|
| FR-W01–W03 | Customers can create multiple named projects, add both partners’ names, a wedding date, a location and notes, and edit their own records. |
| FR-W04–W05 | Each project supports multiple named events on any dates, with a type, start, end, location and description. Events can cross midnight. |
| FR-W06 | The wedding date drives the countdown. Setup progress counts names, date and first event. The schedule is chronological and the calendar highlights event days. |
| FR-W07 | Marking a project completed or archived makes it read-only. Customers can return it to planning. |
| FR-W08 | Existing booking references restrict event changes and deletion. Changing the main date leaves the schedule intact. |
| FR-L01, FR-L02, FR-L04 | English and Khmer interfaces share project URLs by ID. User-entered text is preserved. Calendar dates use localized month and weekday names. |

Provisional planning decisions allow a project to start with just its name. Overlapping activities display warnings so concurrent family ceremonies can be recorded. Restore and reopen both return a project to PLANNING. The initial setup indicator and the Sprint 6 checklist measure separate kinds of progress.

## Sprint 4 acceptance rules

| Reference | Implemented behavior |
|---|---|
| FR-B01–B02 | A customer chooses a published, eligible service, an event from their own active project and a service interval. Identical live submissions conflict. |
| FR-B03–B05 | An administrator starts verification, checks the shop directly, selects an available eligible resource and attests to the price and availability. A rejection includes a reason. |
| FR-B06–B07 | Only the owner can accept. The service rechecks the deadline and catalog eligibility and acquires the exact interval before confirming. Repeat acceptance of the same confirmed offer returns its existing result. |
| FR-B08–B10 | Owners can cancel before confirmation. A confirmed reservation cannot be withdrawn or released through the manual block controls. Sprint 5 adds the separate cancellation decision. |
| FR-B11–B13 | Fulfillment requires an administrator and a finished service interval. Every transition records its actor and time, with a null actor for system expiry. Accepted prices survive catalog edits. |
| FR-B14–B15 | Staff manage manual blocks. Customers see their own active requests and history with status, dates, agreed prices and published rejection reasons. Managers have no booking access. |
| FR-L01–L05 | Both roles can switch between Khmer and English. The request page retains its selected package. User-entered text, including shop replies, keeps its original language. |

The service window provisionally fits entirely within its event. An unconfirmed request expires at service start, even when it has not yet been reviewed. Only an accepted offer occupies a booking slot. Availability previews are advisory. An unaccepted offer can lose its slot. The customer can wait for the time to reopen or cancel and request another service time. Staff contact the shop outside the application. Confirmation is independent of payment.

## Sprint 5 acceptance rules

| Reference | Implemented behavior |
|---|---|
| FR-B09–B10, BR-11–BR-13, BR-19 | A confirmed booking supports one pending cancellation. Its owner supplies a reason. Only an administrator may approve or reject. Approval releases the reservation and cancels the booking. Rejection leaves the booking confirmed and retains the time. Fulfilled bookings are ineligible. |
| FR-F01–F02 | Set or revise a wedding total and plan spending in named categories. The owner can rename categories, adjust amounts and remove empty categories. |
| FR-F03–F04 | Record, edit, move and delete personal expenses with a date, amount, description and category. An optional booking must belong to the same wedding. |
| FR-F05–F06 | Compute allocated, unallocated, spent and remaining USD amounts with decimal arithmetic. Remaining equals total less personal expenses. |
| FR-F07, BR-14–BR-16 | Show confirmed and completed booking values separately. Linking an expense does not add the booking price to spending. Approved cancellations leave personal entries intact. Payment and refunds stay with the shop. |
| FR-F08–F09 | Warn when total allocation or spending exceeds the wedding budget. Compare spending to each category allocation and filter entries by category. |
| FR-L01–L04 | Both roles can complete the workflows in Khmer or English. Language links retain the wedding ID. Original user-entered reasons, replies, categories and notes remain unchanged. |

Provisional choices allow resubmission after rejection and require a customer-visible rejection explanation. A pending request blocks fulfillment until staff resolve it. A new expense link can reference a confirmed or completed service. A later cancellation keeps the existing link available for historical context. Budget totals and category plans may be zero. Overspending is recorded with a warning. Project completion and archival make financial data read-only.

## Sprint 6 acceptance rules

| Reference | Implemented behavior |
|---|---|
| FR-G01–G02, FR-G08 | Only the owning customer can add, search, edit and remove guests. Show total, pending, attending and declined counts for the wedding. |
| FR-G03–G06, FR-G09, BR-17 | Issue a private link for one person, share outside the app and respond without an account. One current reply may change before expiry. Replacement and revocation invalidate the old link immediately and keep the reply. |
| FR-G07 | Record an offline answer or reset it to pending without issuing a link. Revoke a live link if further guest changes should be blocked. |
| FR-T01–T05 | Create, edit, delete, complete and reopen tasks. Show priority, deadline, overdue and upcoming work. Round completed tasks divided by all tasks to a whole percent. An empty checklist shows 0%. |
| FR-T06–T07 | Group dated tasks with scheduled events in local date order. Preserve overnight end dates. Support a reminder on the due date, 1, 3, 7 or 14 days ahead, or off. |
| FR-N01–N02 | Customers receive booking changes including expiry and cancellation outcomes. Active administrators receive new booking and cancellation requests. |
| FR-N03–N05 | Show a reminder per eligible task and the latest guest reply per person. Mark one or all visible notifications read. Managers have no operational inbox. |
| FR-L01–L04 | English and Khmer cover both customer sections, public invitations and inboxes. Switching languages retains the invitation fragment or wedding ID. |

Completed and archived weddings keep guest and task data readable by the owner. They suspend public RSVP access, edits and task reminders. Restoring planning re-enables unexpired links. The two definite answers are attending and declined. Older undecided answers remain pending until confirmed. The system sends no messages outside the app.

## Sprint 7 acceptance rules

| Reference | Implemented behavior |
|---|---|
| FR-A04 | Public recovery accepts a normalized email. Valid links allow one password replacement before expiry. Replacement, suspension and successful reset invalidate earlier grants. A reset revokes all sessions. |
| FR-A05 | All account holders can update their display name and preferred language. Explicit language switching preserves the original user text. |
| FR-A06–A07 | Administrators search and activate or suspend customers. Managers cannot access customer records, alter operational data or read audit logs. Public registration continues to produce CUSTOMER accounts only. |
| FR-D01 | Owners see per-project event and guest counts, completed tasks and progress. |
| FR-D02 | Administrators see pending booking verification and pending cancellation counts across all dates. |
| FR-D03–D07 | Date-filtered daily requests, current outcomes, conversion and cancellation rates, agreed service totals and popular shops and categories are available to both staff roles. |
| FR-D08 | No guest lists, wedding notes, personal expenses, contact information or booking-level identifiers appear in the aggregate report. |
| NFR-13 | Successful account changes and administrative actions are recorded. New booking history entries write audit records transactionally, including background expiry. The administrator can filter a read-only log. |
| FR-L01–L05 | English and Khmer cover profile, reset, staff navigation, reports, filters, confirmation dialogs and event labels. Review by human speakers remains an acceptance step. |

The [thesis validation guide](thesis-validation.md) maps the nonfunctional requirements to executed tests, operational limits and the human acceptance plan.

## Sprint sequence and exit criteria

1. **Foundation.** Run the two builds, deploy migrations, repeat seeds and verify authentication, session invalidation, staff access and owner isolation.
2. **Catalog.** Admin manages bilingual shops, categories, packages, media and eligible resources. Visitors see only published and active records. Preserve historical references on deactivation.
3. **Wedding planning.** Add couple names, local dates, multiple ceremonies, archival and edit validation around existing bookings. Extend owner isolation to every child route.
4. **Booking.** Implement request, verification, offer, acceptance, expiry, rejection and fulfillment. In one transaction recheck the current state and offer expiry, acquire a reservation, snapshot price and append history. Test two concurrent acceptances, duplicate submissions and a competing manual block.
5. **Cancellation and budget.** Atomically decide post-confirmation requests and release only on approval. Test rejected requests, price immutability and expense totals.
6. **Guests and tasks.** Deliver scoped RSVP links, revocation, attendance counts, checklist, timeline and reminders. Test cross-wedding access and expired invitations.
7. **Reports and thesis validation.** Add privacy-preserving aggregates, audit coverage, password recovery and account management. Run backup/restore, load tests, browser accessibility checks and bilingual user acceptance before the defense.

Assign one lead each to API, database/integration, UI/localization and QA/thesis evidence. Review authorization and schema changes across leads at each sprint boundary.
