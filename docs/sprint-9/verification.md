# Final verification · លទ្ធផលផ្ទៀងផ្ទាត់ចុងក្រោយ

**17 December 2026 · Wedding Management V3.0 · Sprint 9**  
[Presenter guide / មគ្គុទ្ទេសក៍បង្ហាញ](README.md) · [Recorded rehearsal / រូបភាពហាត់សម](Offline-demo.html) · [Acceptance register / បញ្ជីទទួលយក](../sprint-8/UAT.html)

## Local release checks · ការពិនិត្យក្នុងម៉ាស៊ីនមូលដ្ឋាន

A private PostgreSQL 17 cluster used a local Unix socket. The final run created an empty database, built NestJS and Next.js for production with Node 24.15.0, and sent API tests through the web proxy. Browser workflows ran sequentially in Chrome using Playwright. The concurrency tests sent competing writes within each test. Both external recovery settings were empty. No production database, real guest, shop communication or payment was used.

ការសាកល្បងចុងក្រោយបានបង្កើតមូលដ្ឋានទិន្នន័យ PostgreSQL 17 ទទេ និងដាច់ដោយឡែក សាងសង់ NestJS និង Next.js និងបញ្ជូនតេស្ត API តាមប្រូកស៊ីវេប។ Playwright ដំណើរការលំហូរការងារតាមលំដាប់ក្នុង Chrome។ តេស្តការប្រកួតប្រជែងផ្ញើសំណើដំណាលគ្នា។ ប្រើទិន្នន័យសន្មត គ្មានការផ្ញើអ៊ីមែលពិត ការទាក់ទងហាង ឬការបង់ប្រាក់។

| Check / ការពិនិត្យ | Observed result / លទ្ធផល |
|---|---|
| Prisma and builds | Schema validation, client generation, TypeScript and both production builds passed. / ផ្ទៀងផ្ទាត់រចនាសម្ព័ន្ធ បង្កើតកម្មវិធីភ្ជាប់ និងសាងសង់ទាំងពីរជោគជ័យ។ |
| Database setup | Migrations 001–008 applied. Seed ran twice. Prisma reported current status. / អនុវត្តការផ្លាស់ប្តូរ ៨ និងបញ្ចូលទិន្នន័យដើមពីរដង។ |
| Integration | **41/41 passed**, zero failed or skipped. / ជោគជ័យ ៤១ ក្នុងចំណោម ៤១ គ្មានករណីរំលង។ |
| Browser workflows | **8/8 passed**, including the two-couple sequence independently in Khmer and English. / លំហូរ ៨ ជោគជ័យ រួមទាំងការប្រកួតកក់ទាំងពីរភាសា។ |
| Upgrade and restore | Populated 007 → 008, custom-format backup, matching row counts and checksums for 27 application tables, audit trigger and reservation exclusion checked. / ស្ដារតារាង ២៧ និងផ្ទៀងផ្ទាត់ចំនួន និងតម្លៃត្រួតពិនិត្យ។ |
| Local read sample | 300/300 within 2 seconds, median 5 ms, p95 9 ms, maximum 12 ms. / អាន ៣០០ ដងក្នុងកម្រិតពីរវិនាទី មេដ្យាន ៥ មិល្លីវិនាទី និង p95 ៩ មិល្លីវិនាទី។ |
| Fixture cleanup | Zero users, bookings, sessions, audit rows, guests, reservations and notifications remained in the final test database. The temporary cluster was stopped. / បានសម្អាតទិន្នន័យសាកល្បង និងបិទម៉ាស៊ីនទិន្នន័យបណ្តោះអាសន្ន។ |
| Defense stack | 11 views per language with external browser requests blocked. All three local catalog covers decoded. Checked 375, 768 and 1,280 px across selected screens. / ពិនិត្យ ១១ ទំព័រក្នុងមួយភាសា ដោយបិទសំណើខាងក្រៅ និងផ្ទៀងផ្ទាត់រូបភាពក្នុងម៉ាស៊ីន។ |
| Offline backup | All 11 recorded screens loaded offline at 375 and 1,366 px. Navigation and zoom passed. / រូបភាពទាំង ១១ បើកបានដោយគ្មានបណ្តាញ អាចប្តូរទំព័រ និងពង្រីកបាន។ |

The seven previous browser scripts cover registration and logout, catalog administration, scheduling, booking, budget and cancellation, RSVP and tasks, account recovery and reports. [The eighth script](../../tests/defense-browser.mjs) adds stale-offer handling. [Booking integration tests](../../tests/booking.test.mjs) cover true concurrent acceptance and distinguish touching intervals from overlaps.

## Fix and reproduction · បញ្ហា និងការកែតម្រូវ

The first run passed the original 39 tests and seven browser workflows. An offered card still claimed a time was open after another couple had reserved it. A new regression test first failed because the listing supplied no occupancy field. The API now checks offered intervals against reservations in one batched query. It returns only a boolean to the customer. The offer remains valid until its deadline, but an occupied interval shows **Time unavailable** and removes the acceptance button after a refresh or conflict. Approval releases the interval. A new check then restores the button if the offer remains valid. A manual block has the same effect and its reason stays private. Only the final transaction can secure a reservation.

តេស្តដើម ៣៩ និងលំហូរ ៧ ជោគជ័យ ប៉ុន្តែសំណើមួយនៅតែបង្ហាញថាពេលទំនេរ ទោះគូផ្សេងបានកក់រួច។ តេស្តថ្មីបង្ហាញការខ្វះទិន្នន័យនេះ។ ឥឡូវ API ពិនិត្យចន្លោះពេលសំណើជាមួយតារាងកក់ ហើយបង្ហាញតែស្ថានភាពទំនេរ។ ពេលផ្ទុកឡើងវិញ ឬប៉ះទង្គិច ទំព័របង្ហាញ **ពេលនេះមិនទំនេរ** និងលាក់ប៊ូតុងបញ្ជាក់។ ក្រោយអនុម័តការបោះបង់ ប៊ូតុងអាចប្រើវិញបើសំណើមិនទាន់ផុតកំណត់។ មូលហេតុបិទពេលដោយដៃនៅជាឯកជន។

The first scripted rehearsal used a broad alert selector. The corrected script targets the booking notice directly. A complete rerun passed on new fictional data. The operator launcher opened five isolated Chrome sessions and exited cleanly. A separate fresh round then passed the preflight, including repeat startup. The ready-state database held four accounts, two offers, zero reservations, zero signed-in sessions and one unanswered invitation. Project and volume names are unique to each new round. The prior application on port 3000 remained separate.

លំហាត់ស្វ័យប្រវត្តិដំបូងបានជ្រើសសារព្រមានទូលំទូលាយពេក។ ក្រោយកែឱ្យជ្រើសសារការកក់ផ្ទាល់ លំហាត់ពេញលេញជោគជ័យ។ កម្មវិធីបើកផ្ទាំងប្រាំដាច់ដោយឡែក និងបិទដោយជោគជ័យ។ ជុំថ្មីមានគណនីបួន សំណើតម្លៃពីរ មិនទាន់មានការកក់ជាប់ គ្មានវគ្គចូលប្រើនៅសល់ និងការអញ្ជើញមួយរង់ចាំចម្លើយ។

## Reproduce on an isolated installation · វិធីធ្វើតេស្តឡើងវិញ

Use a dedicated empty PostgreSQL test database and private recovery mailbox. Export `DATABASE_URL`, `WEB_ORIGIN`, and `API_INTERNAL_URL` before building. Use the same variables in each terminal. The example uses the standard localhost origin. The measured run used the isolated web proxy on port 3109. Keep email delivery disabled. These suites create records and require the API and tests to point to the same database.

ប្រើមូលដ្ឋានទិន្នន័យទទេដាច់ដោយឡែក និងប្រអប់អ៊ីមែលសាកល្បងឯកជន។ កំណត់អថេរបរិស្ថានដូចគ្នាតាមស្ថានីយបញ្ជាទាំងអស់មុនសាងសង់។ API និងតេស្តត្រូវប្រើមូលដ្ឋានទិន្នន័យដូចគ្នា។ បិទសេវាផ្ញើអ៊ីមែលខាងក្រៅ។

```sh
npm ci
npx --no-install prisma validate
npm run build
npm run migrate
npm run seed
npm run seed
npx --no-install prisma migrate status
# In separate terminals
npm run api
npm run web
# Test terminal, with the same exported environment
export TEST_API_URL="$WEB_ORIGIN/api/"
npm test
npx playwright install chromium
npm run test:browser
CONFIRM_TEST_DATABASE=yes node tests/read-load.mjs
```

For the backup rehearsal, set `PGHOST` to the Unix socket directory and `PGPORT` to the port of a disposable PostgreSQL 17 cluster with database creation rights, then run `node tests/restore-check.mjs`. This compares this repository’s synthetic schema and data. It excludes Prisma’s deployment ledger. The teacher’s original records have no verified migration.

The load run used ten concurrent local clients after warm-up, 26 weddings, 20 confirmed bookings, one shop and one package. The earlier [Sprint 7 study](../thesis-validation.md) used a separate run and reported p95 of 7 ms. Preserve the dates and samples when citing the thesis or the Sprint 8 deck. Neither measurement establishes production capacity.

**Acceptance remains open.** The 40 human outcomes in the [UAT register](../sprint-8/UAT.html) have not been filled by automation. Native Khmer review, live email, public HTTPS, hosted CI and comprehensive accessibility testing remain unverified. Five historical length constraints described in the [data dictionary](../sprint-8/data-dictionary.md) still require legacy-row review on populated installations.

**ការទទួលយកដោយមនុស្សនៅរង់ចាំ។** លទ្ធផល UAT ៤០ មិនត្រូវបានបំពេញដោយស្វ័យប្រវត្តិទេ។ ការពិនិត្យដោយអ្នកប្រើភាសាខ្មែរ អ៊ីមែលពិត HTTPS សាធារណៈ CI ខាងក្រៅ និងការពិនិត្យភាពងាយចូលប្រើពេញលេញមិនទាន់បានផ្ទៀងផ្ទាត់។ ការស្ដារនេះសាកល្បងទិន្នន័យសន្មតក្នុងគម្រោង។ មិនមានការផ្ទេរទិន្នន័យដើមរបស់គ្រូដែលបានផ្ទៀងផ្ទាត់ទេ។ ល្បឿននេះវាស់លើម៉ាស៊ីនមូលដ្ឋាន និងមិនអាចប្រើទស្សន៍ទាយសមត្ថភាពផលិតកម្មបានទេ។
