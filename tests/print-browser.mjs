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
  const project = 'weddings/' + id;
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  await page.addInitScript(() => { window.print = () => {}; });
  for (const locale of ['en', 'km']) {
    for (const path of [project, project + '/budget', 'bookings', 'reports']) {
      const value = path === 'reports' ? manager : customer;
      await page.context().addCookies([{ name: 'wm_session', value, url: origin }]);
      await page.goto(origin + '/' + locale + '/' + path);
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
