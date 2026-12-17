# Wedding Management · ការការពារសារណា

**Sprint 9 · 17 December 2026**  
[Khmer](http://localhost:3019/km) · [English](http://localhost:3019/en) · [Offline rehearsal / រូបភាពហាត់សម](Offline-demo.html) · [Test results / លទ្ធផលតេស្ត](verification.md) · [Defense notes / កំណត់សម្គាល់](../sprint-8/defense.md)

## Before the panel arrives · មុនគណៈកម្មការមកដល់

Use the repository root, Docker with Compose, Node 24.8 or later in the 24 series, and Chrome. On a new computer, first run `npm ci` and, if Chrome is missing, `npx playwright install chromium`. The initial Docker build needs network access. A prepared round uses local assets, a local database and the loopback web server. Allow Docker time to start. Copy [Offline-demo.html](Offline-demo.html) to the presentation computer as a fallback. It works as a single file.

ប្រើថតដើមនៃគម្រោង Docker ជាមួយ Compose, Node 24.8 ឬកំណែខ្ពស់ជាងនេះក្នុងស៊េរី 24 និង Chrome។ លើកុំព្យូទ័រថ្មី រត់ `npm ci` ជាមុន។ បើគ្មាន Chrome រត់ `npx playwright install chromium`។ ការសាងសង់ Docker លើកដំបូងត្រូវការអ៊ីនធឺណិត។ ជុំដែលបានត្រៀមប្រើរូបភាព និងមូលដ្ឋានទិន្នន័យក្នុងម៉ាស៊ីន។ ចម្លងឯកសារ Offline-demo.html ទុកសម្រាប់បង្ហាញពេលគ្មានបណ្តាញ។

```sh
npm run demo
npm run demo:check
npm run demo:open
```

**Use a fresh round on defense day.** Offers expire after 48 hours or at the service start, whichever comes first. If a quote has been used, an invitation answered or a deadline is near, close the windows with `q`, then run the following. Previous synthetic volumes and access files remain private on the computer.

**បង្កើតជុំថ្មីនៅថ្ងៃការពារ។** សំណើតម្លៃផុតកំណត់ក្រោយ ៤៨ ម៉ោង ឬនៅពេលចាប់ផ្ដើមសេវា យកពេលណាដែលមកដល់មុន។ បើបានប្រើសំណើ ឆ្លើយតបការអញ្ជើញ ឬជិតផុតកំណត់ សូមវាយ `q` ដើម្បីបិទផ្ទាំង ហើយរត់បញ្ជាខាងក្រោម។ ទិន្នន័យសាកល្បង និងឯកសារសិទ្ធិចាស់នៅរក្សាទុកលើម៉ាស៊ីន។

```sh
npm run demo -- --fresh
npm run demo:check
npm run demo:open
```

| Command / បញ្ជា | Effect / លទ្ធផល |
|---|---|
| `npm run demo` | Starts or resumes this round. Reuses the defense image after the first build. / ចាប់ផ្តើម ឬបន្តជុំដដែល។ |
| `npm run demo -- --build` | Rebuilds after source changes. Add `--fresh` when new fixtures are needed. / សាងសង់ឡើងវិញក្រោយកែកូដ។ បន្ថែម `--fresh` បើត្រូវការទិន្នន័យថ្មី។ |
| `npm run demo:check` | Verifies 11 views per language, permissions, two available offers and a pending invitation. Sign-ins generate audit events. / ពិនិត្យទំព័រ ១១ ក្នុងមួយភាសា សិទ្ធិ សំណើពីរ និងការអញ្ជើញរង់ចាំ។ ការចូលគណនីបង្កើតកំណត់ហេតុ។ |
| `npm run demo:open -- --km` | Opens all roles in Khmer. Use `--en` for English. Default presentation uses both languages. / បើកគ្រប់តួនាទីជាភាសាខ្មែរ។ ប្រើ `--en` សម្រាប់អង់គ្លេស។ បើមិនកំណត់ នឹងប្រើទាំងពីរ។ |
| `npm run demo:rehearse` | Executes the live script automatically and **changes this sample round**. Follow it with `npm run demo -- --fresh`. / ហាត់សមស្វ័យប្រវត្តិ និងកែទិន្នន័យជុំនេះ។ បន្ទាប់មកត្រូវបង្កើតជុំថ្មី។ |
| `npm run demo -- --stop` | Stops the dedicated stack and retains its database. / បិទប្រព័ន្ធបង្ហាញ និងរក្សាទុកមូលដ្ឋានទិន្នន័យ។ |

## Live script · ជំហានបង្ហាញផ្ទាល់

In the terminal running the launcher, type the window number and press Enter. Each role has an independent browser session. Keep the terminal and address bar off the projector, particularly during the guest reply. Use full screen or the saved image if needed. Use only fictional data and make no calls to the sample phone numbers.

ក្នុងស្ថានីយបញ្ជាដែលបើកការបង្ហាញ វាយលេខផ្ទាំងរួចចុច Enter។ តួនាទីនីមួយៗប្រើវគ្គចូលប្រព័ន្ធដាច់ដោយឡែក។ លាក់ស្ថានីយបញ្ជា និងរបារអាសយដ្ឋានពីអេក្រង់បញ្ចាំង ជាពិសេសពេលឆ្លើយតបការអញ្ជើញ។ ប្រើអេក្រង់ពេញ ឬរូបភាពបម្រុង។ ប្រើតែទិន្នន័យសន្មត និងកុំហៅទូរសព្ទទៅលេខគំរូ។

| Window / ផ្ទាំង | Presenter action | ជំហានបង្ហាញ |
|---|---|---|
| **1 · A** | Sokha and Dara have a $151.25 photography offer from 09:00 to 11:30. Explain that the shop check was simulated. Select **យល់ព្រម និងបញ្ជាក់ការកក់**. | សុខា និងដារ៉ាទទួលសំណើថតរូប ១៥១.២៥ ដុល្លារ ពីម៉ោង ០៩:០០ ដល់ ១១:៣០។ ពន្យល់ថាការទាក់ទងហាងជាការសន្មត រួចយល់ព្រមបញ្ជាក់។ |
| **2 · B** | Keep the original tab open. Select **Accept and confirm**. The old offer conflicts. The page shows **Time unavailable** and no longer offers confirmation. | រក្សាផ្ទាំងដើម ហើយចុចបញ្ជាក់។ សំណើនេះជាន់ពេល។ ប្រព័ន្ធបង្ហាញថាពេលនេះមិនទំនេរ និងលាក់ប៊ូតុងបញ្ជាក់។ |
| **4 · Manager** | Refresh. Two requests and one confirmation give 50% conversion. Agreed value is $151.25. The manager sees no personal expenses. | ផ្ទុកឡើងវិញ។ សំណើពីរ បញ្ជាក់មួយ ស្មើ ៥០%។ តម្លៃព្រមព្រៀង ១៥១.២៥ ដុល្លារ។ អ្នកចាត់ការមិនឃើញចំណាយឯកជន។ |
| **1 · A** | Open the wedding from the home page. In Budget, show the $100.10 venue deposit and $899.90 remaining. Return to My bookings and submit **Request cancellation** with a reason. | បើកគម្រោងពីទំព័រដើម។ បង្ហាញប្រាក់កក់ទីតាំង ១០០.១០ ដុល្លារ និងថវិកាសល់ ៨៩៩.៩០ ដុល្លារ។ ត្រឡប់ទៅការកក់ រួចស្នើបោះបង់ដោយបញ្ជាក់មូលហេតុ។ |
| **3 · Admin** | Refresh. Open Cancellations and approve A’s request. Until this decision the time is still occupied. | ផ្ទុកឡើងវិញ។ បើកសំណើបោះបង់ រួចអនុម័តសំណើ A។ មុនពេលសម្រេច ពេលវេលានៅជាប់កក់។ |
| **2 · B** | Refresh. B can now confirm the still-valid offer. | ផ្ទុកឡើងវិញ។ គូ B អាចបញ្ជាក់សំណើដែលនៅមានសុពលភាព។ |
| **5 · Guest** | Select **ខ្ញុំនឹងចូលរួម**. No guest login is needed. | ជ្រើស «ខ្ញុំនឹងចូលរួម» ដោយមិនបាច់ចូលគណនី។ |
| **1 · A** | Open Guests to show two attendees. Complete **Confirm flowers** in Checklist. Progress reaches 100%. | បើកបញ្ជីភ្ញៀវ បង្ហាញអ្នកចូលរួមពីរនាក់។ បញ្ចប់កិច្ចការបញ្ជាក់ផ្កា ដើម្បីឱ្យវឌ្ឍនភាពដល់ ១០០%។ |
| **4 · Manager** | Refresh. Both requests were once confirmed. One was cancelled. Conversion is 100%, cancellation is 50%, current agreed value is $151.25. | ផ្ទុកឡើងវិញ។ សំណើទាំងពីរធ្លាប់បានបញ្ជាក់ ហើយមួយបានបោះបង់។ អត្រាបញ្ជាក់ ១០០% អត្រាបោះបង់ ៥០% និងតម្លៃបច្ចុប្បន្ន ១៥១.២៥ ដុល្លារ។ |

**Closing line.** Confirmation reserves the team. The couple pays the shop directly. A cancellation releases the time only after approval. The two-window demonstration is sequential. The integration suite separately tests concurrent writes.

**សេចក្តីបញ្ចប់។** ការបញ្ជាក់រក្សាពេលក្រុមសេវា។ គូស្វាមីភរិយាបង់ប្រាក់ទៅហាងផ្ទាល់។ ការបោះបង់ដោះពេលកក់ក្រោយអនុម័ត។ ការបង្ហាញតាមផ្ទាំងពីរធ្វើតាមលំដាប់។ តេស្តសមាហរណកម្មសាកល្បងការសរសេរដំណាលគ្នាដោយឡែក។

## Recovery and privacy · ការដោះស្រាយបញ្ហា និងឯកជនភាព

- For a short presentation, demonstrate steps 1–3 and use the last image in the offline file to explain the later outcome. Use ← and → to move, click a screenshot to enlarge, and press Escape to return. The images are from a recorded synthetic round, so dates can differ from a new round.
- To show a new request from scratch, use a separate practice round. Choose another catalog package, request within an existing event, verify in window 3, check availability, enter the quote, confirm the simulated shop response and send. This changes the report totals.
- If Docker is stopped, start it and rerun `npm run demo`. If port 3019 is busy, identify its owner before taking action. If Chrome is missing, install Playwright Chromium or set `CHROME_BIN` to an installed browser executable. After repeated sign-ins, allow five minutes for the login limit. The isolated API has no external recovery relay.
- Keep `.defense/` private. It contains randomly generated synthetic credentials, a database secret and the private invitation. The launcher signs in automatically. Do not share this directory or commit it. Each fresh round preserves the previous Docker volume and its private access file. No public deployment or real shop communication is involved.

បើពេលខ្លី បង្ហាញបីជំហានដំបូង និងប្រើរូបចុងក្រោយពន្យល់លទ្ធផល។ ប្រើព្រួញឆ្វេងស្តាំដើម្បីប្តូររូប ចុចរូបដើម្បីពង្រីក និងចុច Escape ដើម្បីត្រឡប់។ ថ្ងៃក្នុងរូបហាត់សមអាចខុសពីជុំថ្មី។ បើចង់បង្ហាញការស្នើសុំតាំងពីដំបូង សូមប្រើជុំផ្សេង ព្រោះចំនួនក្នុងរបាយការណ៍នឹងប្រែប្រួល។

បើ Docker បិទ សូមបើករួចរត់ `npm run demo`។ ពិនិត្យម្ចាស់ច្រក 3019 បើច្រកមិនទំនេរ។ បើខ្វះ Chrome សូមដំឡើង Chromium ឬកំណត់ `CHROME_BIN`។ បើចូលគណនីញឹកញាប់ពេក សូមរង់ចាំប្រាំនាទី។ រក្សាថត `.defense/` ជាឯកជន។ ថតនេះមានគណនីសាកល្បង ពាក្យសម្ងាត់មូលដ្ឋានទិន្នន័យ និងតំណភ្ញៀវ។ កុំផ្ញើ ឬដាក់ចូល Git។ គ្មានការដាក់ឱ្យប្រើជាសាធារណៈ ឬទាក់ទងហាងពិតទេ។
