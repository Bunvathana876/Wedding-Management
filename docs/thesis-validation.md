# Wedding Management · Thesis validation

**Technical review on 17 December 2026**  
The tested increment covers the V3.0 planning and booking workflow through Sprint 7. The evidence below comes from synthetic data on one local machine. Human acceptance is still open. The [requirements baseline](baseline.md), [schema and metric definitions](database.md), [sprint test results](verification.md) and [run instructions](../README.md) provide the supporting detail.

## Evidence by requirement

| V3.0 reference | Method and evidence | Result or remaining work |
|---|---|---|
| NFR-01–02, identity | `integration.test.mjs` and `sprint7.test.mjs` verify password hashing, expiry, revocation, reset replacement and one-time consumption. | Local pass. The delivery channel was a private test mailbox. |
| NFR-03–04, authorization and validation | API tests exercise role, parent, ownership, stale state and invalid input across the seven sprints. | Local pass on covered paths. |
| NFR-05, performance | `read-load.mjs` measures common reads after warm-up. | 300 of 300 within two seconds. See workload below. |
| NFR-06–07, usability | Seven Playwright workflows exercise responsive layouts. Sprint 7 checks headings, language, labels, control names, tab order, dialog dismissal and overflow. | Sampled checks passed. Screen reader, contrast and additional physical devices still need review. |
| NFR-08–09, integrity | PostgreSQL integration tests cover foreign keys, exclusion constraints, stale revisions, racing confirmations and competing cancellation decisions. | Local pass. One overlapping booking can secure a resource. |
| NFR-10, privacy | Cross-wedding access tests, minimal public RSVP preview, account suspension, management report and audit restrictions. | Covered role and data boundaries passed. |
| NFR-11, maintainability | Typed NestJS and Next.js builds, Prisma validation and generated client, reviewed migrations and [OpenAPI](http://localhost:3000/api/docs). | Local pass. |
| NFR-12, recovery | `restore-check.mjs` upgrades populated fixtures and compares source and restored table counts and checksums. | All 27 application tables matched. This is a rehearsal of this repository’s schema. |
| NFR-13, audit | Account events, operator grants, catalog maintenance, resource blocking, cancellations and booking history trigger. | Local pass for sampled operations. The UI and API provide read-only administrator access. |
| NFR-14, localization | Browser workflows navigate English and Khmer, retain original input and switch languages during RSVP and password reset. | Technical checks passed. Human wording and cultural review pending. |
| NFR-15, deployment | Clean local build, repeatable seed, Docker upgrade, migration status, API health and browser smoke tests. | Local pass. No public release or hosted CI result claimed. |

## Local read performance

The academic target is at least 95% of common reads within 2,000 ms. The machine was an Apple M3 Pro with 11 logical CPUs and 18 GiB RAM. Node 24 production builds and PostgreSQL 17 ran on that machine. Requests used the Next.js proxy on loopback. The synthetic dataset contained ten accounts, 26 wedding projects, 20 confirmed bookings, 12 tasks, six guests, one shop and one package.

Seven customers, two managers and one administrator warmed each of their five routes once. Each client then made 30 sequential reads alongside the other nine clients. Measurement includes fetching and parsing JSON. Percentiles use the nearest rank, rounded up to milliseconds. The final run produced the following results.

| Path under /api | Reads | Median ms | p95 ms | Maximum ms |
|---|---:|---:|---:|---:|
| /auth/me | 60 | 2 | 4 | 4 |
| /catalog/shops | 60 | 5 | 7 | 8 |
| /catalog/packages | 60 | 6 | 7 | 8 |
| /weddings | 42 | 3 | 5 | 7 |
| /bookings | 42 | 4 | 10 | 12 |
| /reports/overview | 18 | 6 | 11 | 11 |
| /reports/weddings/count | 18 | 3 | 4 | 4 |
| **All requests** | **300** | **4** | **7** | **12** |

The sample covers warmed reads on a small database. It cannot establish production capacity, mobile network latency, high-volume behavior or password-hashing throughput.

## Reproduce the checks

Start the [local stack](../README.md) on a dedicated test database. Keep external mail disabled. Install the host dependencies and generate the Prisma client. With the default Compose origin and an existing local `.env` file, run from the project root.

```sh
npm ci
npm run generate
docker compose exec api npm test
npx playwright install chromium
export TEST_API_URL=http://localhost:3000/api/
TEST_MAIL_CONTAINER=1 node --env-file=.env tests/sprint7-browser.mjs
CONFIRM_TEST_DATABASE=yes node --env-file=.env tests/read-load.mjs
```

Run the remaining six browser workflows listed in the README for a full regression. The CI workflow uses an isolated PostgreSQL service and reads the local mailbox on the same host as the API. Avoid running two suites simultaneously against the same database because operational notifications are shared with active administrators.

### Restore rehearsal

Install PostgreSQL 17 command-line tools and use an operator-owned local test cluster with permission to create databases. Set PGHOST to its Unix socket directory and PGPORT to its port. The example assumes the local cluster uses the system socket directory.

```sh
PGHOST=/tmp PGPORT=5432 node tests/restore-check.mjs
```

The script creates two random disposable databases from template0. It applies SQL migrations through 007, inserts synthetic records, applies 008, runs `pg_dump -Fc` and `pg_restore --exit-on-error`, compares content and checks an audit trigger and exclusion constraint. It removes only the databases created by the rehearsal. The dump stays in memory. The rehearsal uses SQL directly and therefore excludes Prisma’s deployment ledger.

For a real backup, use a protected storage destination, restrict access, encrypt off-machine copies and include the migration ledger. Restore into a separate empty database with compatible PostgreSQL extensions. Verify migration status, application counts, critical records, permissions and health before switching the application. Invalidate stale sessions and recovery grants after rollback. Never use real invitations, credentials or private user records in thesis evidence.

## Human acceptance · ការធ្វើតេស្តទទួលយកដោយអ្នកប្រើប្រាស់

Use fictitious records and separate browser profiles for the couple, administrator, manager and guest. Repeat each scenario in both languages. Record the tester, date, device, language, observed outcome, defects and retest result. All rows await human review.

| Role | English scenario and expected outcome | សេណារីយ៉ូ និងលទ្ធផលរំពឹងទុក |
|---|---|---|
| Customer | Create a wedding and two ceremonies, including one across midnight. Switch languages. Names and local dates stay correct. | បង្កើតគម្រោងអាពាហ៍ពិពាហ៍ និងពិធីពីរ រួមទាំងពិធីឆ្លងកាត់អធ្រាត្រ។ ប្តូរភាសា ហើយពិនិត្យឈ្មោះ និងកាលបរិច្ឆេទ។ |
| Administrator and customer | Publish a bilingual shop, request a service, verify availability, offer a price and confirm. A competing confirmation cannot take the same slot. | ផ្សព្វផ្សាយហាងជាពីរភាសា ស្នើសុំសេវា ពិនិត្យពេលទំនេរ ផ្តល់តម្លៃ និងបញ្ជាក់ការកក់។ មិនអាចកក់ជាន់ពេលគ្នាបានទេ។ |
| Customer and administrator | Reject a cancellation, then approve a new request. The slot releases only on approval and a recorded deposit remains. | បដិសេធសំណើលុបចោល រួចអនុម័តសំណើថ្មី។ ពេលកក់ទំនេរវិញតែក្រោយអនុម័ត ហើយប្រាក់កក់នៅក្នុងបញ្ជីចំណាយដដែល។ |
| Guest and customer | Respond without signing in. Verify the count, revoke the link and complete a task. Its reminder disappears. | ឆ្លើយតបដោយមិនចូលគណនី។ ពិនិត្យចំនួនភ្ញៀវ ដកហូតតំណ និងបញ្ចប់កិច្ចការ។ ការរំឭកត្រូវបាត់។ |
| Account holder | Save a language, reset the password and sign in again. The old link and sessions no longer work. | រក្សាទុកភាសា កំណត់ពាក្យសម្ងាត់ថ្មី រួចចូលគណនីវិញ។ តំណ និងវគ្គប្រើប្រាស់ចាស់លែងដំណើរការ។ |
| Administrator | Suspend and reactivate a customer. Verify the status changes in the audit log. | ផ្អាក និងធ្វើឱ្យគណនីអតិថិជនសកម្មឡើងវិញ។ ពិនិត្យការផ្លាស់ប្តូរក្នុងកំណត់ហេតុសវនកម្ម។ |
| Manager | Filter by date and compare totals with the fixture. Guest details, expenses and administrator controls are unavailable. | ជ្រើសកាលបរិច្ឆេទ និងផ្ទៀងផ្ទាត់ចំនួនសរុប។ មិនបង្ហាញព័ត៌មានភ្ញៀវ ចំណាយឯកជន ឬមុខងារអ្នកគ្រប់គ្រងទេ។ |

For the defense, explain the distinction between agreed service value and private spending. Demonstrate that payment happens outside the platform. Show the formula and date window before discussing any conversion figure. Avoid interpreting these synthetic records as evidence of actual customer demand.
