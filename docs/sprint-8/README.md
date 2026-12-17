# Wedding Management · ឯកសារសារណា

**V3.0 · Sprint 8 · 17 December 2026**  
[Open the bilingual start page](Start.html) · [បើកទំព័រចាប់ផ្តើម](Start.html)

| Material / ឯកសារ | How to use it / របៀបប្រើ |
|---|---|
| [Thesis](Thesis.pdf) · [សារណា](Thesis.html) | Read the 21-page, six-chapter study. Enter the institution, programme, four authors, supervisor and academic year in the HTML cover. / អានសារណា ៦ ជំពូក ចំនួន ២១ ទំព័រ។ បំពេញស្ថាប័ន ជំនាញ និស្សិតបួននាក់ សាស្ត្រាចារ្យណែនាំ និងឆ្នាំសិក្សាក្នុងគម្រប HTML។ |
| [Deployment guide](Deployment.pdf) · [មគ្គុទ្ទេសក៍ដំឡើង](Deployment.html) | Follow the eight-page guide from a complete source checkout. The final page has an editable release record in HTML. / អនុវត្តតាមឯកសារ ៨ ទំព័រដោយប្រើកូដគម្រោងពេញលេញ។ អាចបំពេញកំណត់ត្រាដាក់ឱ្យប្រើក្នុង HTML នៅទំព័រចុងក្រោយ។ |
| [Offline UAT register](UAT.html) · [សន្លឹកតេស្តសម្រាប់បោះពុម្ព](UAT.pdf) | Run 20 cases in each language. Save JSON before closing and keep each original run. Print all cases for review. / សាកល្បង ២០ ករណីក្នុងមួយភាសា។ រក្សា JSON មុនបិទ និងទុកលទ្ធផលដើម។ បោះពុម្ពសម្រាប់ពិនិត្យ។ |
| [Editable presentation](page://page_38f9fcb4dc008191b05c858bb58719d6) · [កំណត់សម្គាល់ការពារសារណា](defense.md) | The 13-slide presentation lives in Spaces and is separate from the archive. The rehearsal script, demo steps, offline figures and six panel questions are local. / បទបង្ហាញ ១៣ ស្លាយស្ថិតនៅក្នុង Spaces ដាច់ពីឯកសារបង្ហាប់។ កំណត់សម្គាល់ ជំហានបង្ហាញ រូបភាព និងសំណួរប្រាំមួយមានក្នុងថតនេះ។ |
| [Models](models.md) · [វចនានុក្រមទិន្នន័យ](data-dictionary.md) | Open the four diagram sources in a Markdown viewer supporting Mermaid. Match keys and constraints to 27 tables in the dictionary. / បើកគំនូសតាងទាំងបួនក្នុងកម្មវិធី Markdown ដែលគាំទ្រ Mermaid។ ផ្ទៀងផ្ទាត់សោ និងលក្ខខណ្ឌនៃតារាង ២៧។ |

## Preparing a submission · ការត្រៀមប្រគល់

Use a modern browser with Noto Sans Khmer or a comparable Khmer font. The self-contained HTML files work offline. Select the dotted lines on the cover to enter approved names, choose **Save edited copy**, and use **Print or save PDF** with A4 paper, 100% scale, background graphics on, browser headers and footers off. Inspect title wrapping after editing. The PDFs have fixed print layouts. For changes to chapter text, edit the HTML source. Khmer text copied from a PDF can lose character order in some readers. Use the HTML for copying text.

ប្រើកម្មវិធីរុករកទំនើប និងពុម្ពអក្សរខ្មែរដូចជា Noto Sans Khmer។ ឯកសារ HTML ដំណើរការដោយមិនត្រូវការអ៊ីនធឺណិត។ ចុចបន្ទាត់ចុចៗលើគម្រប បំពេញឈ្មោះត្រឹមត្រូវ រក្សាច្បាប់ចម្លង និងបោះពុម្ពទំហំ A4 មាត្រដ្ឋាន ១០០% បើកផ្ទៃខាងក្រោយ ហើយបិទក្បាល និងជើងទំព័ររបស់កម្មវិធីរុករក។ ពិនិត្យការចុះបន្ទាត់ក្រោយកែ។ សូមប្រើ HTML សម្រាប់កែខ្លឹមសារ ឬចម្លងអត្ថបទខ្មែរ ព្រោះការចម្លងពី PDF ខ្លះអាចប្តូរលំដាប់តួអក្សរ។

The six-chapter structure follows the project plan. An official institutional template, contributor names, supervisor details and approval signatures were unavailable. Confirm required front matter, formatting, ethics review, terminology and references with the department. The proposed 12-minute defense split, participant protocol and 40-pass acceptance rule are editable planning choices.

រចនាសម្ព័ន្ធ ៦ ជំពូកអនុវត្តតាមផែនការគម្រោង។ មិនទាន់មានគំរូផ្លូវការ ឈ្មោះសមាជិក សាស្ត្រាចារ្យណែនាំ ឬហត្ថលេខាអនុម័ត។ ផ្ទៀងផ្ទាត់ទំព័រដើម ទម្រង់ ការពិនិត្យក្រមសីលធម៌ ពាក្យបច្ចេកទេស និងឯកសារយោងជាមួយដេប៉ាតឺម៉ង់។ កាលវិភាគការពារ ១២ នាទី ផែនការសិក្សា និងលក្ខខណ្ឌជោគជ័យ ៤០ គឺជាសំណើដែលអាចកែបាន។

## Test and evidence boundaries · ដែនកំណត់នៃភស្តុតាង

- **Sprint 7 technical evidence.** [Recorded checks](../verification.md) and [study design](../thesis-validation.md) report 39/39 automated tests, 7/7 browser workflows, 300 measured local reads and a synthetic 27-table restore. These are prior technical results. Sprint 8 did not rerun the entire application suite.
- **Sprint 8 local verification.** Compose configuration validated. The existing database was healthy, migration job exited 0 and Prisma reported all eight migrations current. Home and catalog in both languages, health and API documentation returned HTTP 200. Read-only PostgreSQL catalog inspection matched all 27 table names and 153 column names against Prisma and identified 37 foreign keys. Five text-length checks enforce writes while historical validation remains open.
- **Document checks.** The 21 thesis pages, eight deployment pages and 22 paper UAT pages were rendered and inspected. Chrome at 375, 768 and 1,320 px showed no horizontal overflow in the register. Synthetic form checks covered independent language results, issue filtering, export and import with Khmer text, invalid-file rejection without data loss, full printing while filtered, approval gating and approval invalidation after an edit. Editable cover and release record copies were saved and checked. All 13 presentation slides have speaker notes.
- **Human acceptance.** All 40 results start as not run. The form is a local record, without a trusted electronic signature. Store exported runs and sanitized evidence in an access-controlled location outside this repository. The reviewed JSON replaces the whole form on import. Compare simultaneous participants’ files manually. Do not store passwords, URLs containing private tokens, customer details or personal guest records.
- **Pending external work.** No participant interviews, native-language approval, comprehensive accessibility assessment, public HTTPS or live email validation, hosted CI pass, production rollback or verified legacy import are claimed.

លទ្ធផលរបស់ដំណាក់កាលទី ៧ មកពីការសាកល្បងបច្ចេកទេសក្នុងម៉ាស៊ីនមូលដ្ឋាន។ ដំណាក់កាលទី ៨ បានផ្ទៀងផ្ទាត់សេវា ផ្លូវវេបប្រាំមួយ តារាង ២៧ វាល ១៥៣ សោបរទេស ៣៧ និងឯកសារសម្រាប់ប្រើប្រាស់។ លក្ខខណ្ឌប្រវែងប្រាំត្រូវការពិនិត្យទិន្នន័យចាស់។ បានសាកល្បងការរក្សា និងនាំចូលលទ្ធផលជាភាសាខ្មែរ និងអង់គ្លេស និងការបោះពុម្ពដោយទិន្នន័យសន្មត។

ការធ្វើតេស្តដោយមនុស្សទាំង ៤០ លទ្ធផលនៅមិនទាន់បានអនុវត្ត។ ការសម្ភាសន៍ ការពិនិត្យដោយអ្នកប្រើភាសាខ្មែរ ការវាយតម្លៃភាពងាយចូលប្រើពេញលេញ HTTPS សាធារណៈ អ៊ីមែលពិត CI លើម៉ាស៊ីនខាងក្រៅ ការស្ដារប្រព័ន្ធផលិតកម្ម និងការនាំចូលទិន្នន័យចាស់នៅមិនទាន់បញ្ជាក់។ រក្សាភស្តុតាងនៅទីតាំងមានសុវត្ថិភាពក្រៅគម្រោង។ ការនាំចូលជំនួសទិន្នន័យទាំងមូល។ ប្រៀបធៀបលទ្ធផលអ្នកចូលរួមផ្សេងគ្នាដោយដៃ។

[Scope and assumptions](../baseline.md) · [Database review](../database.md) · [Original directory transcription](../../Wedding%20Planner%20-%20source%20schema.md) · [Project instructions](../../README.md)
