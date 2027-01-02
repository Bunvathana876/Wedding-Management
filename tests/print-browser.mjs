import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { sprint5Fixtures } from './sprint5-fixtures.mjs';

const { setup, wedding, db, cleanup } = sprint5Fixtures();
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
const origin = process.env.WEB_ORIGIN;
try {
  const { customer, manager } = await setup();
  const { id, bookingId } = await wedding(27, true);
  await db.budgets.create({ data: { wedding_id: id, total_usd: 200, allocations: { create: {
    category: 'Venue', amount_usd: 175, expenses: { create: {
      booking_id: bookingId, deposit: true, note: 'Deposit', amount_usd: 51.24, spent_on: new Date(),
    } },
  } } } });
  await db.guests.createMany({ data: Array.from({ length: 120 }, (_, i) => ({
    wedding_id: id, name: 'សុភា Guest' + String(i + 1).padStart(3, '0'), email: 'private' + i + '@example.test',
  })) });
  const project = 'weddings/' + id;
  const page = await browser.newPage();
  await page.clock.setFixedTime(new Date('2035-04-27T02:10:00Z'));
  page.setDefaultTimeout(10000);
  await page.addInitScript(() => { window.print = () => {}; });
  for (const locale of ['en', 'km']) {
    await page.context().addCookies([{ name: 'wm_session', value: customer, url: origin }]);
    await page.goto(origin + '/' + locale + '/' + project + '/guests');
    await page.locator('.guest-row').first().waitFor();
    await page.emulateMedia({ media: 'print' });
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator('.check-in tbody tr').count(), 120);
    assert.doesNotMatch(await page.locator('body').innerText(), /@example|rsvp#/);
    const path = process.env.PRINT_DIR && process.env.PRINT_DIR + '/guests-' + locale + '.pdf';
    const pdf = await page.pdf({ path, preferCSSPageSize: true });
    assert.ok(pdf.length > 1000);
    await page.emulateMedia({ media: 'screen' });
    for (const path of [project, project + '/budget', 'bookings', 'reports']) {
      const value = path === 'reports' ? manager : customer;
      await page.context().addCookies([{ name: 'wm_session', value, url: origin }]);
      await page.goto(origin + '/' + locale + '/' + path);
      if (path === project) {
        await page.locator('.run-sheet summary').click();
        await page.locator('.run-sheet .warning').waitFor();
      }
      if (path.endsWith('/budget')) {
        await page.locator('.estimate summary').click();
        assert.match(await page.locator('.estimate').innerText(), /151\.25[\s\S]*51\.24[\s\S]*100\.01/);
      }
      await page.locator('.print-report').first().click();
      await page.emulateMedia({ media: 'print' });
      await page.locator('.report-paper').waitFor();
      const text = await page.locator('body').innerText();
      assert.match(text, /Wedding Management/);
      assert.doesNotMatch(text, /Private note|Private schedule|@example|rsvp#/);
      assert.ok((await page.pdf({ format: 'A4' })).length > 1000);
      await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
      await page.emulateMedia({ media: 'screen' });
    }
  }
  console.log('Bilingual schedule, statement, confirmation and management PDFs passed.');
} finally {
  await browser.close();
  await cleanup();
}
