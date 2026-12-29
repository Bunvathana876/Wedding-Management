# Wedding Management · Sprint 13

A Khmer and English wedding planner and service directory. Couples can share a checklist, schedule events, seat guests, compare vendors, book services and track payments. Administrators manage the directory and review bookings. Managers can review aggregate reports.

**[Latest updates and verification](docs/UPDATE.md)** · [Docker setup](#start-with-docker-compose) · [Source setup](#run-from-source) · [Testing](#verify) · [HTTP API](#http-contract)

## New in December 2026

- **Shared checklist** — Invite a partner to view the timeline or help manage tasks.
- **Service packages** — Compare up to three vendors’ offers side by side.
- **Budget & expenses** — Track deposits, spending and the amount due for each booking.
- **Guests & RSVP** — Assign tables to attending guests. Combine attendance and invitation filters, then print a check-in list for the guests currently shown.
- **Wedding plan** — Export the whole schedule or one selected day as an iCalendar file.
- **GitHub Actions** — Check English and Khmer layouts at nine screen widths and run automated accessibility scans.

## Choose how to run the app

| Setup | Browser | PostgreSQL from the host |
| --- | --- | --- |
| Existing macOS build with `npm start` | [Khmer](http://localhost:3013/km) · [English](http://localhost:3013/en) | Configured by `DATABASE_URL` |
| Docker Compose with the included override | [Khmer](http://localhost:3001/km) · [English](http://localhost:3001/en) | `127.0.0.1:5435` |
| Separate API and web processes | [Khmer](http://localhost:3000/km) · [English](http://localhost:3000/en) | Configured by `DATABASE_URL` |

### Upgrade an existing installation

Back up PostgreSQL first. With the intended database running and its `DATABASE_URL` exported in your shell, run `npm ci`, rebuild for your web port, then run `npm run migrate` before restarting. Prisma deploys pending migrations. The macOS launcher reads `.env.local` at startup, while the migration command needs the URL in the shell or `.env`. Check the database target before migrating. Existing installations need no sample data.

### Restart an existing macOS build

Run `npm start` from the project root. The launcher requires an existing build and migrated database. If you need to rebuild for this launcher, run `API_INTERNAL_URL=http://127.0.0.1:4013 npm run build` first. Next.js sets the API proxy destination at build time.

The launcher checks the shell, then `.env.local`, then `.env` for `DATABASE_URL`. If none is set, it tries the local Homebrew PostgreSQL database `wedding_sprint13`. To start the Compose database automatically, start Docker Desktop and put `START_COMPOSE_DB=1` and a matching database URL in `.env.local`. An exported `DATABASE_URL` skips automatic startup.

## Start with Docker Compose

From the repository root, run `cp -n .env.example .env` to create a local configuration if needed. The included [Compose override](compose.override.yaml) changes the host ports from the sample defaults. For a fresh setup, set `WEB_ORIGIN=http://localhost:3001` in `.env` and change the host port in `DATABASE_URL` from `5434` to `5435`. Keep the database name and credentials consistent with the database you intend to use.

```sh
docker compose up -d --build
docker compose ps
curl http://localhost:3001/api/health
```

The links in the usage guide below use the Compose port. If you chose another setup, use its browser port instead.

Open [Wedding Management in Khmer](http://localhost:3001/km) or [English](http://localhost:3001/en). Create an account, sign in, create a named wedding, switch languages, then sign out. The same account and projects work in both languages. Run `docker compose logs api web migrate` to troubleshoot and `docker compose down` to stop. The database uses a named volume.

The migration service waits for PostgreSQL, deploys all eleven migrations and seeds the language codes. For local development the sample password is intentionally public. Choose a private URL-safe database password before using real data and keep the connection URL consistent. Serve the app over HTTPS and set WEB_ORIGIN to its exact public origin before external use. The web server proxies /api to NestJS. API_INTERNAL_URL configures Next.js rewrites at build time and server-rendered catalog reads at runtime. Only the web port and the loopback database port are published.

## Manage an account and recover access

Open **My account** (គណនីរបស់ខ្ញុំ) to edit your display name and preferred language. Saving a new language switches the profile screen and sets the language on subsequent sign-ins. The language links remain available for temporary changes. Email and role cannot be changed from the profile.

Use [Forgot password?](http://localhost:3001/en/recover) or [ភ្លេចពាក្យសម្ងាត់?](http://localhost:3001/km/recover) to request an expiring link. The same response is shown for active, unknown and suspended addresses. Use a registered test account for a local demonstration. On localhost with both relay settings empty, the API writes a private test message on its own host. Read the latest message from that host, substituting your test address.

```sh
docker compose exec api node prisma/local-mail.cjs person@example.test
# For a source installation on the same machine as the API
node --env-file=.env prisma/local-mail.cjs person@example.test
```

Open the printed link privately. It works once for 30 minutes. A new request replaces the previous token. A successful reset signs out all devices. The development mailbox is accessible only to the operating system account running the API and privileged operators. Treat its files and terminal output as credentials. Never use this setup for real user recovery.

For external delivery, set `WEB_ORIGIN` to your public HTTPS origin. Configure the API with `RECOVERY_RELAY_URL` and `RECOVERY_RELAY_SECRET` for a trusted HTTPS mail relay. It must accept a bearer-authenticated JSON POST with `to`, `subject` and `text`, return 2xx and avoid logging message bodies. Restart the API. Outside loopback, recovery returns 503 without a valid configuration. Delivery is asynchronous and a failed send invalidates that token. No live provider is configured by this repository.

## Review operations and reports

Register separate test accounts for each role. An operator with database access may promote a dedicated active customer account after verifying the email and ownership. Use the administrator command in the catalog section or the following manager command. Both revoke sessions and outstanding reset grants and write an operator audit entry.

```sh
docker compose exec api npm run grant-admin -- manager@example.test MANAGER
```

- Customers see their own task progress, guest count and scheduled event count under **My weddings**.
- Administrators and managers can open [Reports](http://localhost:3001/en/reports) or [របាយការណ៍](http://localhost:3001/km/reports). Filter by request date in Phnom Penh. Reports include daily trends, conversions, cancellations, agreed service value and the ten most requested shops and categories. Managers have read-only aggregate access.
- Administrators also see the current verification and cancellation workload across all dates. Open [Customers](http://localhost:3001/en/admin/customers) to search and suspend or reactivate a customer. Suspension revokes sessions and reset grants. Existing wedding and booking data stays intact.
- [Audit log](http://localhost:3001/en/admin/audit) lists administrative actions, account events and booking changes. Filter by date, action or actor/record UUID. Only administrators may view these records. See [report definitions and audit coverage](docs/database.md#sprint-7-account-security-reporting-and-audit).

## Plan a wedding

Sign in as a customer at the [Khmer workspace](http://localhost:3001/km) or [English workspace](http://localhost:3001/en). Each account can manage several private wedding projects.

1. Give the project a name. Enter both partners’ names and the wedding date now or add them later. Open the project from **My weddings**. Under **Edit details**, you can also set the location and private notes.
2. Choose **Add event** to schedule a ceremony, reception, photo session or other activity. Enter its name and start and end dates and times. Location and description are optional. You can schedule activities on different days and across midnight.
3. Select a calendar date to filter the agenda and use that date for a new event. **Show all events** restores the full schedule. Overlap warnings allow parallel activities. The wedding countdown and event calendar use Phnom Penh time (UTC+7) regardless of the browser timezone. Changing the main wedding date leaves events at their original times.
4. Edit or remove individual events. Mark a project complete or archive it to make it read-only. Reopen or restore it to resume planning. The list can be filtered by status.

Select **Export schedule** to download all events as an `.ics` file. Select a calendar date and use **Export this day** to download only the visible events. An overnight event keeps its original start and end times. Use **Show all events** to clear the date filter.

The setup indicator counts the couple’s names, the wedding date and the first scheduled event. The wedding checklist tracks the actual tasks separately. An existing project created with just a name remains editable. Switching languages preserves the project URL and the original text the couple entered.

## Invite guests and collect replies

1. Open a wedding and select **Guests & RSVP** (ភ្ញៀវ និងការឆ្លើយតប). Add one person by name and optional email. Search the list or filter by attendance.
2. Choose **Create invitation**, check the deadline in Phnom Penh time and copy the private link while the dialog is open. Share it directly with that person. Anyone with the link can see this invitation and change its answer until the deadline. The app does not send email or SMS.
3. Try the link in a private browser window. Switch between Khmer and English, accept or decline, and return to the owner’s guest list to check the totals. The guest needs no account. The owner can record a reply received offline or reset it to pending.
4. Use **Replace link** if the link was lost or shared by mistake. Both replacement and revocation invalidate the old link while preserving attendance. Removing the guest deletes the invitation and reply. Completing or archiving a wedding suspends access. Reopening it restores links that are still valid.

Open **Seating plan** and add a named table with 1–50 seats. Choose an attending guest at the destination table to seat or move them. The occupancy diagram shows how many seats are free. A declined or cleared RSVP releases the seat. Move or unseat everyone before removing a table.

For follow-up, choose **Pending** and **No active link** to find guests who still need a way to respond. Choose **Clear filters** to reset the list. For the reception, select **Attending** and choose **Print check-in list**. The printout includes guest names, table assignments, attendance responses and blank checkboxes. It omits email addresses and invitation links.

Links use the origin displayed in your browser. A localhost link works only on this computer. For other devices, serve the web app through a reachable HTTPS origin, set `WEB_ORIGIN` to that exact origin, restart the stack and create invitations there. The default Compose ports are bound to loopback. Keep the database private. The secret follows the URL fragment marker and is submitted in a POST body. Keep invitation links and request bodies out of logs and screenshots.

## Track tasks and reminders

Open **Checklist & timeline** (បញ្ជីកិច្ចការ និងកាលវិភាគ). Give each task a title, priority and optional due date. Mark tasks complete or reopen them to recalculate progress. **Timeline** groups deadlines and scheduled events by day in Phnom Penh, including events that finish the next day. Undated tasks remain on the checklist.

Choose a reminder on the due date or 1, 3, 7 or 14 days before it. Seven days is the provisional default. Turn reminders off per task. The **Notifications** inbox refreshes when you open or return to the workspace and once a minute while visible. A read reminder becomes unread again when the task becomes due today or overdue. Completing or deleting the task clears its reminder. This is in-app delivery only.

Customers also see guest replies and booking updates. Administrators see incoming booking and cancellation requests. Mark one notification or all as read.

### Share a checklist

1. In **Checklist & timeline**, open **Share planning**. Choose **View only** or **Edit tasks**, then **Create invitation code**.
2. Send the code privately. The first other signed-in customer to enter it under **Join a checklist** on their dashboard receives access. The code appears once, works once and expires after seven days.
3. After the partner joins, assign tasks to either person. An editor can create, change, complete and delete tasks. Both roles can see event names, times, types and locations. Only the owner can change the schedule, manage sharing or open the wedding’s guests, budget, bookings and private notes.
4. The owner can change access or revoke it in **Share planning**. Revocation clears partner assignments and keeps the tasks. Reminders go to the owner.

## Browse and manage the catalog

Open the [English directory](http://localhost:3001/en/catalog) or [Khmer directory](http://localhost:3001/km/catalog). Both are public. Select Shops or Service packages, search in either language and combine category, location and inclusive USD filters. Switching languages or opening a detail page preserves the query. Prices are advertised amounts. Customers arrange payment directly with the shop.

Under **Service packages**, choose **Compare** on up to three packages. Compare shops, locations, advertised prices and included services. Filtering, changing pages and switching languages preserve selections in the URL. On small screens, scroll the comparison table horizontally.

The normal seed creates the two languages. To populate a local demonstration with three fictional shops, sample packages and placeholder phone numbers, run the following once. Repeating it skips previously created shops and preserves edits.

```sh
docker compose exec -e SEED_CATALOG=1 api npm run seed
```

Public registration creates customers. To grant administrator access, register a dedicated account you control, verify the exact address, and replace the example below. The operator command requires database access, revokes existing sessions on promotion and logs the change.

```sh
docker compose exec api npm run grant-admin -- admin@example.test
```

Sign in again and open **Manage catalog** in the workspace. The [English editor](http://localhost:3001/en/admin/catalog) and [Khmer editor](http://localhost:3001/km/admin/catalog) share the same records.

1. Create an active category, then create a shop with its name, description, location in both languages and phone number. Select one or more categories and check Published to list it.
2. Add a resource for the shop, such as a photography team or hall. Enter a package with both translations, included services and the advertised USD amount. Select an eligible resource and publish.
3. Add bilingual media captions. Upload a JPEG, PNG or WebP up to 4 MiB, supply a direct Unsplash photo URL, or enter a YouTube watch link. Uploaded images are limited to 16 megapixels and converted to WebP.
4. To hide a listing, edit it and clear Published or Active. Deactivation preserves historical booking links. A shop also disappears if its last category is deactivated. A package disappears if it has no active eligible resource or its shop becomes hidden.

The [budget, booking, planning and catalog API explorer](http://localhost:3001/api/docs) documents requests and session requirements. The machine-readable contract lives at [/api/openapi.json](http://localhost:3001/api/openapi.json).

## Request and confirm a service

Use separate customer and administrator browser profiles for a demonstration. Use the operator command above to grant the staff role. The system has no vendor accounts. The administrator contacts the shop outside the app. Customers pay the shop directly.

1. As a customer, create a future event in an active project. Browse [English packages](http://localhost:3001/en/catalog?view=packages) or [Khmer packages](http://localhost:3001/km/catalog?view=packages), open a service and choose **Request booking**. Select the wedding and event. Keep the full event time or shorten it and choose **Send request**. Signing in or switching languages preserves the package selection.
2. As an administrator, open [Review bookings](http://localhost:3001/en/admin/bookings) or [ពិនិត្យការកក់](http://localhost:3001/km/admin/bookings). Choose **Start verification**, then **Check availability**. Contact the shop, select an eligible resource, enter the quoted price, tick the verification box and choose **Send offer**. If the shop declines, reject the request with a customer-visible reason before issuing an offer.
3. As the customer, refresh [My bookings](http://localhost:3001/en/bookings) or [ការកក់របស់ខ្ញុំ](http://localhost:3001/km/bookings). Check the service time, price and expiry before choosing **Accept and confirm**. Only successful acceptance reserves the time. If another booking or a manual block wins the slot, the request stays unconfirmed. The customer may retry if availability returns, or cancel and request another time.
4. Use **Status history** on a booking to review its changes. Customers may cancel before confirmation. Confirmed bookings stay reserved until a cancellation is approved. After the service ends an administrator can mark it fulfilled if there is no pending request.
5. Staff can use **Unavailable times** to add or release a manual block. A block and a confirmed booking cannot overlap for the same resource. The admin-only reason and resource names are hidden from customers.

Provisional defaults use one eligible resource per booking, USD with two decimal places, Phnom Penh time and a 48-hour offer deadline capped at service start. Requests must start in the future and fit within one event. Adjust the policy in consultation with the thesis team before changing existing promises. See the [acceptance rules](docs/baseline.md) and [transaction design](docs/database.md).

## Cancel a confirmed booking

1. Open [My bookings](http://localhost:3001/en/bookings) or [ការកក់របស់ខ្ញុំ](http://localhost:3001/km/bookings). On a confirmed service, open **Request cancellation**, enter a reason and submit. The booking stays confirmed, its time stays reserved and it remains part of the confirmed service total.
2. With an administrator account, open [Review bookings](http://localhost:3001/en/admin/bookings) or [ពិនិត្យការកក់](http://localhost:3001/km/admin/bookings). Select **Cancellations** and review the reason. **Reject cancellation** requires a reply and preserves the reservation. **Approve cancellation** asks for confirmation, cancels the booking and releases its time together.
3. Refresh the customer page to see the outcome. After a rejection the customer can submit a new request. Approved cancellations move to **History**. Fulfilled bookings cannot be cancelled. The original agreed price and any personal expenses remain recorded. Settle any refund directly with the shop.

## Manage a wedding budget

Open a wedding from the [English workspace](http://localhost:3001/en) or [Khmer workspace](http://localhost:3001/km). Choose **Budget & expenses** or **ថវិកា និងចំណាយ**. The page is private to the project owner. The URL is `/{locale}/weddings/{id}/budget`.

1. Set a total in USD and add named categories with planned amounts. Edit the total or rename and adjust individual categories. To remove a category, first move or remove its expenses.
2. Choose **Add expense**, enter a description, category, amount and date paid, and optionally select a confirmed or fulfilled booking for this wedding. Use the category filter to review entries. You can edit, move, unlink or remove them.
3. The remaining balance equals the total minus recorded expenses. Unallocated funds equal the total minus category plans. Each category shows its own spending and balance. Warnings flag excess allocations and spending without blocking an accurate record.
4. For a deposit, tick **Deposit** and link the expense to its booking. **Payment tracker** subtracts all linked payments from each confirmed or fulfilled booking. An overpayment stops at zero due for that booking. Unlinked expenses still count toward spending. To classify an older deposit, edit its existing expense instead of adding a second entry.

For example, recording a USD 100 deposit against a USD 300 booking leaves USD 200 due and USD 900 of a USD 1,000 budget. Cancelling removes that booking from outstanding payments and keeps the USD 100 expense. Record payments manually. The app does not transfer funds or issue refunds.

Completed and archived weddings keep their budget in read-only mode. Reopen or restore the wedding to make changes. The app checks the project revision on edits to prevent conflicting saves from overwriting each other.

## Run from source

Use Node 24.8 or later in the 24.x series and PostgreSQL 17 with btree_gist available. Stop any full Compose stack first. Copy `.env.example` to `.env` if needed. For this setup use `WEB_ORIGIN=http://localhost:3000`, `API_INTERNAL_URL=http://127.0.0.1:4000` and the host database port `5435` with the included override. Load your trusted local configuration in the API terminal.

```sh
set -a
. ./.env
set +a
docker compose up -d --wait db
npm ci
npm run build
npm run migrate
npm run seed
npm run api
```

In a second terminal run `npm run web`. For frontend development run `npm run dev -w apps/web`. Restart the API after rebuilding it with `npm run build -w apps/api`. A separately managed PostgreSQL instance can be selected with DATABASE_URL. The database role running migrations needs permission to install btree_gist.

## Verify

Use a **dedicated test database**. The suites create accounts and bookings, change sessions, and clean up fixtures. Keep both recovery relay settings empty. Set `WEB_ORIGIN` to the exact browser origin and point `DATABASE_URL` at the same test database as the API. For Compose, use the host port in the terminal and the internal database address inside the containers.

For a quick check inside the Compose test stack, run `docker compose exec api npm test` and `docker compose exec api npx --no-install prisma migrate status`.

For the full suite, start the API and web app and open a separate terminal at the project root. If you only installed dependencies inside Docker, run `npm ci` and `npm run generate` on the host first. Export the test environment variables first. For a containerized API, also export `TEST_MAIL_CONTAINER=1` so the recovery tests can read its local test mailbox.

```sh
export TEST_API_URL="${WEB_ORIGIN}/api/"
npm test
npx playwright install chromium
npm run test:browser
SEED_CATALOG=1 npm run seed
npm run test:ui
```

Run these commands in order. The UI checks use sample shops and packages from the catalog seed. Set `CHROME_BIN` to use an installed Chrome executable. The [GitHub workflow](.github/workflows/ci.yml) runs the suites against a fresh PostgreSQL database. See [verification results](docs/UPDATE.md#verification) for the latest recorded run.

## HTTP contract

All paths below start with /api. Send JSON and the configured Origin on mutations. Authentication uses an opaque HttpOnly, SameSite=Strict cookie. HTTPS origins get Secure cookies. Login creates an independent seven-day session, logout revokes the presented session, and protected requests reread expiry, account status and role. Passwords use salted Argon2id v1 (64 MiB, three passes, one lane). Two simultaneous derivations per process bound memory use.

| Method and path | Input or access | Result |
|---|---|---|
| GET /health | Public | 200 after database probe, 503 on failure |
| POST /auth/register | email, password | 201 customer; invalid or extra fields 400, duplicate 409 |
| POST /auth/login | email, password | 200 public account and session cookie, invalid credentials 401 |
| POST /auth/logout | Session cookie | 204, cookie cleared |
| GET or PATCH /auth/me | Active session, optional displayName and preferredLocale on edit | Own id, email, role, display name and preference |
| POST /auth/forgot-password | Email and optional locale | 202 generic acknowledgement or 503 if delivery is unavailable |
| POST /auth/reset-password | Token and new password | 204 and all sessions revoked |
| GET /reports/overview | Admin or manager, optional from and to | Aggregate metrics and rankings, admin workload only for ADMIN |
| GET /admin/customers | Admin, optional q, status and page | Customer accounts only, 20 per page |
| PATCH /admin/customers/:id | Admin, active boolean | Activate or suspend one customer |
| GET /admin/audit | Admin, optional from, to, action, id and page | Recent audit entries, 20 per page |
| POST /weddings | Customer, name and optional details | 201 wedding owned by the current customer |
| GET /weddings | Customer | Own projects with status, revision and event count |
| GET or PATCH /weddings/:id | Owner | Read details with sorted events or edit project fields |
| PATCH /weddings/:id/status | Owner, status | PLANNING, COMPLETED or ARCHIVED |
| GET or POST /weddings/:id/guests | Owner, name and optional email on create | Guest list, link status and attendance counts |
| PATCH or DELETE /weddings/:id/guests/:guestId | Owner | Update or remove a guest |
| POST or DELETE /weddings/:id/guests/:guestId/invitation | Owner, future expiresAt on POST | Issue or replace with a one-time display of the token, or revoke |
| PATCH /weddings/:id/guests/:guestId/response | Owner, response or null | Record attendance or reset to pending |
| POST /weddings/:id/guests/tables | Owner, name and capacity (1–50) | Add a table |
| DELETE /weddings/:id/guests/tables/:tableId | Owner | Remove an empty table |
| PATCH /weddings/:id/guests/:guestId/seat | Owner, tableId or null | Seat, move or unseat a guest |
| POST /rsvp/preview | Invitation token | One guest’s invitation and current response |
| POST /rsvp/respond | Invitation token and response | Record or change an answer before expiry |
| GET or POST /shared-plans | Customer, code on POST | List shared checklists or accept an invitation |
| POST, PATCH or DELETE /weddings/:id/tasks/share | Owner, canEdit on POST or PATCH | Invite one partner, change permission or revoke |
| GET or POST /weddings/:id/tasks | Owner or partner, editing access and title required on create | Checklist, progress and chronological events |
| PATCH or DELETE /weddings/:id/tasks/:taskId | Owner or editing partner | Change, complete, reopen or delete a task |
| GET /notifications | Customer or admin | Refresh reminders and return personal notices |
| POST /notifications/:id/read or /notifications/read | Customer or admin | Mark one or all visible notices read, 204 |
| GET or POST /weddings/:id/events | Owner | Read schedule or create an event |
| GET, PATCH or DELETE /weddings/:id/events/:eventId | Owner | Read, edit or remove a single event in this project |
| GET or POST /bookings | Customer, eventId, packageId, startsAt, endsAt on creation | Own history or 201 request |
| POST /bookings/:id/accept | Owner, empty body | Confirm once or 409 on conflict or expiry |
| POST /bookings/:id/cancel | Owner, empty body | Withdraw an unconfirmed request |
| POST /bookings/:id/cancellations | Owner, reason | 201 pending cancellation on a confirmed service |
| POST /admin/bookings/:id/cancellations/:requestId/decision | Admin, decision APPROVED or REJECTED and note required on rejection | 200 for a single decision on that pending request |
| GET or PATCH /weddings/:id/budget | Owner, totalUsd on write | Private totals, category breakdown, bookings, expenses and revision |
| POST /weddings/:id/budget/allocations | Owner, category and amountUsd | 201 with updated budget |
| PATCH or DELETE /weddings/:id/budget/allocations/:allocationId | Owner | Edit category and planned amount or remove an empty category |
| POST /weddings/:id/budget/expenses | Owner, allocationId, note, amountUsd, spentOn and optional bookingId and deposit flag | 201 with updated budget |
| PATCH or DELETE /weddings/:id/budget/expenses/:expenseId | Owner | Edit or delete entry and return updated budget |
| GET /admin/bookings | Admin | Operational queue and history |
| POST /admin/bookings/:id/verify | Admin | Begin verification |
| GET /admin/bookings/:id/availability | Admin | Eligible resources and current availability |
| POST /admin/bookings/:id/offer | Admin, resourceId, priceUsd, shopVerified=true | Offer with stored expiry |
| POST /admin/bookings/:id/reject | Admin, reason | Reject before an offer |
| POST /admin/bookings/:id/complete | Admin | Fulfill a confirmed booking after service ends |
| GET or POST /admin/bookings/blocks | Admin, resourceId, startsAt, endsAt, reason on creation | Resources and manual blocks or 201 block |
| DELETE /admin/bookings/blocks/:id | Admin | 204 for a manual block only |
| GET /admin/accounts/count | Admin | Account count |
| GET /reports/weddings/count | Admin or manager | Aggregate wedding count |
| GET /catalog/categories | Public | Active categories |
| GET /catalog/shops or /catalog/packages | Public, q, category UUID, location, min, max, page, size | Matching page and total, 12 items by default, 48 maximum |
| GET /catalog/shops/:id or /catalog/packages/:id | Public | Visible details or 404 |
| GET /catalog/photos/:id | Public | Published WebP image or 404 |
| GET /admin/catalog | Admin | Catalog snapshot including drafts |
| GET /admin/catalog/photos/:id | Admin | Uploaded photo preview |
| POST /admin/catalog/:type | Admin | Create a record |
| PUT or DELETE /admin/catalog/:type/:id | Admin | Replace a record or deactivate it |

Missing or invalid sessions return 401 on protected routes. Disallowed roles and cross-origin writes return 403. Each staff endpoint checks permission on the server. For a staff demonstration, register a dedicated account, then have the database operator use the role command above. Public registration always assigns CUSTOMER.

### Guests, invitations and tasks

Guest and task writes support the same quoted `If-Match` revision as the planner. Guest names have a 160-character limit. Set `expiresAt` to a future instant with an explicit offset or Z. Anonymous preview and response requests use a JSON `token` field. The two answers are `ATTENDING` and `DECLINED`. Only owners can reset with null. Invalid, expired, replaced and revoked links return 404. An actual change of answer advances the wedding revision. Refresh before retrying a conflicting edit.

Tasks accept `assignedTo` (OWNER, PARTNER after joining, or null), `title` (up to 180 characters), `priority` (LOW, MEDIUM or HIGH), `dueOn` (YYYY-MM-DD or null), `completed` (boolean) and `remindDays` (0, 1, 3, 7, 14 or null to disable). See the [interactive API reference](http://localhost:3000/api/docs).

### Budget and cancellation inputs

Budget writes accept the same quoted If-Match revision as the planner. Amounts use up to ten whole digits and two fractional digits. Use a positive amount for each expense and a nonnegative amount for budgets and categories. Dates use YYYY-MM-DD. On expense edits send the full entry. Omit bookingId to keep its link or supply null to unlink. A duplicate category, a stale revision, removal of a nonempty category and a second pending cancellation return 409. Only the booking owner and reviewing administrators can read cancellation reasons and replies.

### Planning data and edit conflicts

Project fields are `name`, `partnerOne`, `partnerTwo`, `weddingDate` (YYYY-MM-DD), `location` and `notes`. Supply null to clear an optional field. Events take `name`, `kind`, `location`, `description`, `startsAt` and `endsAt`. Provide an explicit offset or Z on both instants, for example `2030-03-21T08:00:00+07:00`. Event kinds are CEREMONY, RECEPTION, PHOTO_SESSION and OTHER. Responses use UTC timestamps.

The editor sends the quoted project revision in the If-Match header when changing a project or its schedule. A stale edit returns 409. Reload the project before retrying. Cross-customer requests return 404. The [schema review](docs/database.md) describes linked booking protections.

## Migration and verification evidence

Migration 001 creates identity and owner-scoped projects. Migration 002 stages the other domains. Migration 003 adds catalog visibility, bilingual fields, media storage and indexes. Migration 004 adds project details, status, event kinds and schedule indexes. Migration 005 adds booking timestamps, a rejection reason, duplicate protection, queue and history indexes, and agreed price protection. Resolve any pre-existing duplicate live requests before deploying 005. Migration 006 adds cancellation review metadata, expense links and category constraints. Review category names that differ only in case or surrounding spaces before upgrading a populated database. Migration 007 extends invitations for manual replies and revocation, adds task priority and reminder settings, and connects notifications to guests, tasks and bookings. Migration 008 adds profile fields, recovery safeguards, booking audit triggers and report indexes. Migration 009 adds tables and guest seating. Migration 010 marks existing expenses as non-deposits by default. Migration 011 adds partner invitations and task assignments. Apply with `prisma migrate deploy` and keep the SQL history under version control. Database checks, exclusion constraints and partial unique indexes must survive future migrations. The database seed is repeatable. It contains no sample users or default staff passwords.

Further reading for the thesis project includes the [validation guide](docs/thesis-validation.md), [requirements and backlog](docs/baseline.md) and [logical database design](docs/database.md).

Login allows ten attempts per normalized email per five-minute window per process. A multi-instance deployment would need shared throttling.
