# Logical schema review

The saved teacher Designer archive contains an empty relationship array. The workspace transcription describes ten directory and account tables. The archive informed this redesign. It supplies neither a dataset nor a verified SQL constraint export. The migrations initialize a fresh PostgreSQL schema. Data import would require the original SQL export and a separately tested mapping.

| Tables | Relationships and integrity |
|---|---|
| users, sessions, password_reset_tokens | Normalized unique email, three enumerated roles, account-owned expiring tokens. Session rows store only token digests. |
| languages, categories, shops, shop_categories, shop_translations, shop_media | Each shop/category pair and shop/locale pair is unique. Translation locale references a supported language. Media belongs to a shop. |
| packages, package_translations, resources, package_resources | Package and resource belong to a shop. Composite foreign keys prevent cross-shop eligibility. Each translated package has one row per language. |
| weddings, events | Many projects per owner and many events per wedding. Ending instants follow starts. |
| bookings, booking_history, cancellation_requests, resource_reservations | Event identifies the owning wedding. Assigned resource must be eligible for the package. Offered and confirmed rows require price, resource and expiry. One open cancellation per booking. Exclusion constraint prevents overlapping occupied slots, including manual blocks. A booking reservation matches its booking interval and resource exactly. |
| budgets, allocations, expenses | One total per wedding, one allocation per wedding/category, expenses inherit ownership through their allocation. Decimal checks bound amounts. |
| tasks, guests, invitations | Tasks and guests each belong to one wedding. A unique guest reference keeps one current RSVP. Each non-null link digest is unique. |
| notifications, audit_logs | Notifications belong to a recipient and can reference one task, guest or booking. Audit entries retain actor, action, affected identifier and timestamp. |

The eight rows above cover 27 application tables. Prisma also maintains its own migration ledger. SQL migrations are authoritative for checks, partial indexes and GiST exclusion. Use forward migrations and inspect the SQL before applying. A database pull can infer a singular reverse relation for the composite reservation FK that Prisma 6 rejects. The checked-in client uses a list on the reverse side and PostgreSQL independently enforces UNIQUE(booking_id).

**Enforcement boundary.** Booking commands enforce authorized transitions, active catalog membership, deadlines and atomic confirmation. The API appends status history without exposing edit or removal routes. PostgreSQL protects accepted prices. The RSVP service verifies a private link against the current wedding state, owner status and database clock. A foreign key alone cannot enforce the actor or lifecycle rules. Customer access is scoped through the wedding owner for both planning and bookings. Seed installs Khmer and English idempotently and creates no login accounts.

**Legacy mapping.** The shops directory maps to shops and translations. Photo and video records map conceptually to shop_media. Shop categories become a many-to-many classification. Account types become explicit roles. The original shop type and ambiguous photo detail links need data-owner review before import. A legacy session code must never become a valid new session.

## Sprint 2 catalog migration

Migration 003 keeps 27 application tables. It adds active flags to categories, shops, resources, resource assignments and media. Packages gain a publication flag. New and previously staged packages start unpublished. Existing media starts inactive for administrator review. The migration adds a Khmer location, translated package descriptions, bilingual captions and bounded WebP storage alongside external media links. Previously staged locations remain readable as a fallback.

The API saves shop and package translations, relationship changes and audit entries in one serializable transaction. Replacing package eligibility marks removed assignments inactive so that existing bookings keep their foreign keys. Deactivating an entity retains its row. An inactive shop, category or resource hides dependent content through public query filters. Reactivating it can restore previously published listings. Administrator-only reads include drafts and inactive rows. Public photo requests check visibility again.

The same-shop composite foreign keys from migration 002 remain authoritative. The API verifies resource activity and publication prerequisites. A resource represents a team, room or other unit a booking may reserve. Eligibility does not establish availability for any particular time.

## Sprint 3 wedding planning migration

Migration 004 extends weddings and events while retaining all 27 application tables. Existing wedding rows receive PLANNING status and revision zero. Both partner names, main date, location and notes can be added later. Existing events retain IDs and times, receive kind OTHER and can have a description. The schedule index orders events by wedding, start and ID. An additional index supports booking checks by event.

A wedding date uses PostgreSQL DATE and an API calendar string. Event start and end use timestamptz. End must be strictly later than start. The Phnom Penh calendar uses half-open intervals, so an event ending at midnight occupies the previous day. Separate events may overlap. Resource reservation exclusion still applies independently.

The API requires CUSTOMER and checks the project owner on every route. Nested event queries also check the parent project ID. Writes lock the owned project, check its revision when supplied, check lifecycle and increment the revision in the same transaction. A rejected write rolls back that increment. The editor sends the revision even for event changes. The API retains compatibility with clients that omit If-Match.

| Booking state | Planning behavior |
|---|---|
| REQUESTED, VERIFYING, OFFERED, CONFIRMED | Protect the main date and location, block completion and archival, and protect the linked event’s times, type and location. |
| COMPLETED | Preserve the linked event’s schedule, location and type. |
| CANCELLED, EXPIRED, REJECTED | Allow event schedule edits. |
| Any booking history | Prevent event deletion. The foreign key also preserves the reference. |

These rules are enforced by the planning API. New bookings acquire the same project lock as schedule changes and archival before checking the event and project state.

## Sprint 4 booking migration

Migration 005 retains all 27 tables. It adds creation, shop verification and confirmation times, a bounded rejection reason, and indexes for the review queue, offer deadlines and ordered history. Previously staged rows receive the migration time as their creation default. Their unknown verification and confirmation timestamps remain null. The migration does not invent historical actions. It stops if two live rows have the same event, package, start and end. Inspect and resolve any duplicates before deploying on a populated system.

| Command | Integrity boundary |
|---|---|
| Request | The API checks the owner, PLANNING state and interval under the project lock. It requires a visible package and active same-shop resource. The partial unique index protects against simultaneous exact duplicates. |
| Verify and offer | Commands lock the booking. A verified offer stores the chosen resource, decimal quote, verification time and deadline. The administrator who issued it is recorded in booking_history. The offer creates no reservation. |
| Accept | In the same transaction, lock the owned booking and qualifying catalog rows, insert the reservation, read PostgreSQL time after any wait and reject a late acceptance. Update the status and confirmation time and append history. A failed check rolls back the entire transaction. Repeat acceptance returns the previously confirmed result. |
| Prices | The quote becomes the agreed amount without reading the advertised price again. A database trigger prevents a price change during acceptance and after confirmation, including fulfillment. |
| Manual block | Insert into the same resource_reservations table with a reason and no booking. The release operation checks for a null booking ID. Both commands append staff audit records. |
| Expire | A minute worker and on-demand checks before booking and planning operations update due rows and insert system history together. The status check under lock prevents double expiry. Acceptance checks the clock independently of the worker. |

The GiST exclusion in migration 002 arbitrates concurrent inserts for the same resource. Its half-open ranges permit adjacent reservations. A conflict returns HTTP 409. A successful booking reservation must match the booking ID, resource and both endpoints through the composite foreign key. No additional hold or payment record is created. The customer can cancel a request, verification or offer. A confirmed booking retains its reservation until cancellation approval. Fulfilled bookings retain their historical reservation.

## Sprint 5 cancellation and budget migration

Migration 006 extends the existing 27 application tables. Review any pre-existing allocation names that collide under `lower(btrim(category))` within a wedding before upgrading. The unique index rejects these duplicates. New or changed rows must pass the text length checks for reasons, categories and expense descriptions. These checks use PostgreSQL NOT VALID to preserve unreviewed legacy rows. Earlier cancellation rows may lack a requester or timestamp. The migration leaves unknown values null.

### Review and resource release

An owner submits a request against a CONFIRMED booking. The existing partial unique index permits one undecided request per booking. Requests and decisions share a booking row lock with fulfillment. The staff command checks both booking and request IDs so an old browser tab cannot act on a newer request. A pending request prevents fulfillment. A request and a rejection appear in the cancellation history without changing the booking status.

The administrator decision, actor, time, reply and audit event are transactional. Rejection requires an explanatory reply. Approval removes the reservation by its unique booking ID, changes the status to CANCELLED and appends booking history within the same transaction. The agreed amount is retained. A conflict returns 409. Rejection allows a new request with a different ID. Neither action changes personal expense entries.

### Finance boundaries

The API traverses the wedding owner on reads and locks that wedding before edits. Nested category and expense IDs are scoped to that wedding. Mutations use the planning revision and return the updated snapshot. The browser supplies If-Match, so concurrent changes based on one revision cannot silently overwrite each other. A standalone read uses repeatable-read isolation.

Expenses reference a category and optionally a booking. A database trigger checks that both belong to the same wedding on insertion or link changes. The API additionally locks and checks the eligibility of a new booking link. There is no API for moving events or categories between weddings. Staff booking views omit all private categories and expense information.

| Figure | Calculation |
|---|---|
| Planned | Sum of category allocations |
| Unallocated | Total budget less planned amount |
| Actual spending | Sum of expense entries, including each linked entry once |
| Remaining | Total budget less actual spending |
| Category balance | Category plan less its own expense entries |
| Agreed service values | Two independent sums of agreed_usd for CONFIRMED and COMPLETED bookings |

All monetary columns use numeric(12,2). The API calculates with Prisma Decimal and serializes budget amounts as decimal strings with two places. Negative differences are retained. A null total means no budget has been configured. A zero total is a valid plan. Expense dates are calendar dates. The browser defaults the date to the current Phnom Penh day.

## Sprint 6 guests, tasks and notifications

Migration 007 extends four existing tables and retains 27 application tables. Indexes support guest names within a wedding, dated tasks, recipient inboxes and booking references. The guest name and task title length checks use `NOT VALID` so old records remain readable. PostgreSQL enforces them on new and updated rows. Review old text before validating these checks on an existing installation.

### Guest access and attendance

Each guest belongs to one wedding. An invitation row can represent an offline reply without a link. A live or expired link has a digest and deadline. Revocation removes the digest, retains the deadline and records a revocation time. Replacement atomically installs a new digest and deadline and clears revocation. Both operations preserve the reply. Deleting a guest removes the invitation and its associated notification.

The API generates 32 random bytes and returns the hex secret only at issuance. It stores a SHA-256 digest. The browser receives the secret through the fragment on the invitation page and sends it in the JSON body of a same-origin POST. Anonymous access returns only the guest name, partner names, wedding date, location, deadline and current answer. It excludes other guests, contact details, IDs and private notes. A lost link must be replaced. An expired, revoked, replaced, removed or otherwise unavailable invitation yields the same 404.

Owner mutations lock the parent wedding, check ownership, planning status and any supplied revision, then increment the revision in the same transaction. A guest request locks the wedding and rereads the digest and database clock after waiting. This serializes replies with edits, link rotation and archival. A changed answer updates the response, timestamp, source, wedding revision and latest guest notice together. An identical guest answer leaves them unchanged. The owner can clear a reply. The original response and timestamp pairing check still applies. Legacy answers retain unknown provenance. The API treats a historical `MAYBE` as pending and leaves the stored row intact until a new answer is recorded.

### Checklist and inbox

Task priority is HIGH, MEDIUM or LOW. The migration defaults to MEDIUM and seven days of advance notice. A null lead disables reminders. A null due date keeps the task off the timeline and out of reminder calculations. The timeline combines dates and the existing event schedule without copying event records.

Inbox reads refresh reminders for the signed-in owner using the PostgreSQL calendar date in Asia/Phnom_Penh. Each task can have one reminder. The same phase retains read status. Moving from upcoming to due today or overdue resets it to unread. Completion, deletion, rescheduling or changing the lead clears stale reminders. A closed wedding hides them. Guest replies likewise update a single notification per guest. Manual corrections clear the previous guest notice.

PostgreSQL triggers create notifications in the same transaction as booking history and cancellation changes, including expiry sweeps. Administrators receive new requests. Owners receive booking changes and cancellation outcomes. Approval is already represented by the cancelled booking transition. Rejection has its own notice. The API checks recipient, current role and customer ownership on list and read operations. Task, guest and booking references cascade on deletion. Older notifications without an associated subject are preserved and excluded from the new customer inbox. No background mail or push worker is required.

## Sprint 7 account security, reporting and audit

Migration 008 retains 27 application tables. User profiles gain a nullable display name of 1–100 trimmed characters and an optional preferred locale of `km` or `en`. Unset preferences leave the chosen sign-in language in place. Roles and login addresses are excluded from profile updates. Administrator activation targets only the CUSTOMER role. Locking the target user serializes suspension with sign-in and password reset. A change of status revokes every session and recovery grant. Reactivation preserves project history and requires a fresh sign-in.

### Recovery lifecycle

Recovery returns a generic 202 to valid requests for active, suspended and unknown addresses. A single API process admits three requests per normalized address in five minutes. Further requests in that window receive the same acknowledgement without delivery. If the transport is unavailable for the deployment, all users receive 503. Process-local limits and asynchronous sending are intended for the thesis deployment. Shared limits, durable delivery retries and operational monitoring remain deployment work.

Each accepted issue for an active account locks its user row and replaces older grants. Only a SHA-256 digest of 32 random bytes represented as hex goes into PostgreSQL. The database checks digest shape and a positive lifetime of at most 30 minutes for newly issued grants. A partial unique index permits one issued grant per account. Older unissued rows are ineligible. The link fragment reaches the reset form and is submitted in a POST body. Reset pages use no-referrer and noindex. Exclude credentials, request bodies, link fragments and private development mail files from diagnostics and backups of project files.

Reset checks eligibility, computes an Argon2id hash, then locks the active user and conditionally consumes the digest against the database clock. One transaction changes the password, removes remaining grants, deletes all sessions and records the event. Concurrent attempts have at most one winner. Login rechecks the hash, active flag and role under a row lock before creating a session.

### Report definitions

All operational report queries share a repeatable-read snapshot. Select a range of 1–366 calendar days inclusive. The default spans today and the previous 29 days. Use the request creation timestamp in Asia/Phnom_Penh from local midnight through the exclusive midnight after the end date. Historical bookings predating migration 005 may carry the date that migration added the creation column. Counts reflect the current outcomes of requests created in the window. They can change after a new confirmation or cancellation.

| Measure | Calculation |
|---|---|
| Requests | Count booking rows, including rejected, withdrawn and expired requests. The daily chart omits empty days. |
| Conversion | Requests with a confirmation timestamp or current CONFIRMED or COMPLETED status divided by all requests. A cancellation after confirmation still counts as a conversion when the timestamp exists. |
| Cancellation | Requests currently CANCELLED divided by all requests, including withdrawals before confirmation. Rates round to one decimal place and show zero when there are no requests. |
| Agreed service value | Exact decimal sum of agreed USD for currently CONFIRMED or COMPLETED bookings. Unaccepted offers and cancelled services contribute zero. This represents neither collected payments nor platform income. |
| Shop popularity | Number of requests for packages at that shop. Include historical requests even after deactivation. |
| Category popularity | Attribute one request to each current category of its shop. Multi-category totals may exceed the request count. Category edits can change past rankings. No per-package category snapshot exists. |
| Admin workload | Current REQUESTED and VERIFYING bookings before their start, plus a separate count of undecided cancellation requests across all dates. Managers receive no workload field. |

The aggregate report reads operational booking and catalog data. Guest names, contact fields, personal expenses and private wedding information are excluded. A customer sees task progress and guest counts only in their owner-scoped project list.

### Audit coverage

The administrator audit view accepts an inclusive date range, exact action and actor or record UUID. Results are sorted by time and integer ID descending in pages of 20. The API serializes the 64-bit ID as text. It exposes no edit or delete operation for audit rows.

Successful registration, sign-in, sign-out, profile updates, recovery issuance and consumption, customer status changes and operator promotions are logged. Existing catalog, resource block and cancellation audit entries remain. A PostgreSQL trigger inserts one event for each new booking history row in the same transaction, including background expiry. Older transitions remain in booking history. Migration 008 never invents historical actors or timestamps. An anonymous request, operator command or system job may have a null actor.

An audit record contains the action, actor ID when established, affected ID and timestamp. It omits passwords, reset links, contact details and free-text reasons. This is an application-level read-only log. The deployment database owner can still modify it. Establish separate operational privileges, retention and protected exports before using real personal data.
