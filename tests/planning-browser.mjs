import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { catalogFixtures } from './catalog-fixtures.mjs';

const { session, cleanup } = catalogFixtures();
const origin = process.env.WEB_ORIGIN;
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
// Catch accidental conversion into the visitor's timezone.
const page = await browser.newPage({
  viewport: { width: 1360, height: 950 },
  timezoneId: 'America/Los_Angeles',
});
page.setDefaultTimeout(8500);
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const button = (name) => page.getByRole('button', { name, exact: true });
const dialog = page.getByRole('dialog');
const field = (name) => page.locator('form [name="' + name + '"]');
const events = page.getByRole('article');
async function calendar(label) {
  const downloaded = page.waitForEvent('download');
  await button(label).click();
  const file = await downloaded;
  assert.match(file.suggestedFilename(), /\.ics$/);
  const data = await readFile(await file.path(), 'utf8');
  for (const line of data.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75);
  assert.doesNotMatch(data, /Ask the family|Family and friends|DESCRIPTION:/);
  return data.replaceAll('\r\n ', '');
}
async function fits() {
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    'Page exceeds device width',
  );
}
async function save(label = 'Save changes') {
  await dialog.getByRole('button', { name: label, exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
  await page.locator('.plan-banner').waitFor();
}
async function add(name, start, end, kind = 'CEREMONY') {
  await page.getByRole('button', { name: /Add event/ }).click();
  await field('name').fill(name);
  await field('kind').selectOption(kind);
  await field('startsAt').fill(start);
  await field('endsAt').fill(end);
  await field('description').fill('Family and friends');
  await field('location').fill('Kampot, សាលមង្គលការ សាលមង្គលការ សាលមង្គលការ');
  await save();
}
try {
  await page.context().addCookies([{ name: 'wm_session', value: await session('CUSTOMER'), url: origin }]);
  await page.goto(origin + '/en');
  await field('name').fill('Our wedding');
  await field('partnerOne').fill('សុខា');
  await field('partnerTwo').fill('Dara');
  await field('weddingDate').fill('2032-02-29');
  await button('Create wedding').click();
  await page.getByRole('link', { name: /Our wedding/ }).click();
  await page.getByText('សុខា & Dara', { exact: true }).waitFor();
  await button('Edit details').click();
  await field('location').fill('Phnom Penh');
  await field('notes').fill('Ask the family about flowers');
  await save();
  assert.equal(await button('Export schedule').count(), 0);
  await add('Evening reception', '2032-02-29T19:00', '2032-03-01T00:30', 'RECEPTION');
  await add('Tea ceremony', '2032-02-29T08:00', '2032-02-29T09:00');
  await add('Family portraits', '2032-02-29T08:45', '2032-02-29T10:00', 'PHOTO_SESSION');
  assert.deepEqual(await events.locator('h4').allTextContents(), [
    'Tea ceremony',
    'Family portraits',
    'Evening reception',
  ]);
  assert.equal(await page.getByText('Overlaps another event').count(), 2);
  await events.nth(1).getByRole('button', { name: 'Edit' }).click();
  await field('startsAt').fill('2032-02-29T10:30');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await dialog.getByText('The end must be later than the start.').waitFor();
  await field('startsAt').fill('2032-02-29T09:00');
  await save();
  assert.equal(await page.getByText('Overlaps another event').count(), 0);
  await page.reload();
  await page.getByText('08:00 – 09:00', { exact: true }).waitFor();
  await fits();
  const all = await calendar('Export schedule');
  assert.equal(all.match(/BEGIN:VEVENT/g).length, 3);
  assert.equal(new Set(all.match(/^UID:.+/gm)).size, 3);
  assert.ok(all.includes('DTSTART:20320229T010000Z\r\nDTEND:20320229T020000Z'));
  assert.ok(all.includes('LOCATION:Kampot\\, សាលមង្គលការ សាលមង្គលការ សាលមង្គលការ'));
  await button('Next month').click();
  await page.locator('[data-day="2032-03-01"]').click();
  assert.equal(await events.count(), 1);
  await page.getByRole('heading', { name: 'Evening reception' }).waitFor();
  const overnight = await calendar('Export this day');
  assert.equal(overnight.match(/BEGIN:VEVENT/g).length, 1);
  assert.ok(overnight.includes('SUMMARY:Evening reception'));
  assert.ok(overnight.includes('DTSTART:20320229T120000Z\r\nDTEND:20320229T173000Z'));
  assert.ok(all.includes(overnight.match(/^UID:.+/m)[0]));
  await button('Show all events').click();
  await page.getByRole('link', { name: 'ខ្មែរ' }).click();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole('heading', { name: 'កាលវិភាគកម្មវិធី' }).waitFor();
  assert.ok(page.url().includes('/km/weddings/'));
  await page.getByText('ថ្ងៃទី២៩ ខែកុម្ភៈ ឆ្នាំ២០៣២', { exact: true }).waitFor();
  await page.getByRole('heading', { name: 'កុម្ភៈ ២០៣២', exact: true }).waitFor();
  await page.getByRole('heading', { name: 'ថ្ងៃអាទិត្យ ថ្ងៃទី២៩ ខែកុម្ភៈ ឆ្នាំ២០៣២', exact: true }).waitFor();
  await fits();
  await events.first().getByRole('button', { name: 'កែសម្រួល' }).click();
  await field('name').fill('ពិធីសែនតែ');
  assert.ok(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth));
  await save('រក្សាទុកការផ្លាស់ប្ដូរ');
  await page.getByRole('heading', { name: 'ពិធីសែនតែ' }).waitFor();
  const khmer = await calendar('នាំចេញកាលវិភាគ');
  assert.ok(khmer.includes('SUMMARY:ពិធីសែនតែ'));
  await page.getByRole('link', { name: 'English' }).click();
  await events.first().getByRole('button', { name: 'Remove' }).click();
  await save('Remove event');
  assert.equal(await events.count(), 2);
  await button('Mark complete').click();
  await save('Mark complete');
  assert.equal(await page.getByRole('button', { name: /Add event/ }).count(), 0);
  await button('Archive').click();
  await save('Archive');
  await button('Restore project').click();
  await save('Restore project');
  await button('Edit details').waitFor();
  await page.getByRole('link', { name: /All weddings/ }).click();
  await page.getByText(/2 Events/).waitFor();
  await fits();
  assert.deepEqual(errors, []);
  console.log(
    'Passed project editing, calendar, overlaps, midnight crossing, Khmer mobile scheduling, removal and archival.',
  );
} finally {
  await browser.close();
  await cleanup();
}
