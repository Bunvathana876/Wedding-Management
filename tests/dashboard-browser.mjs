import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { sprint5Fixtures } from './sprint5-fixtures.mjs';

const { db, setup, wedding, cleanup } = sprint5Fixtures();
const origin = process.env.WEB_ORIGIN;
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
try {
  const { customer, packageId } = await setup();
  const { id, bookingId } = await wedding(17, true, '5700.00');
  const second = await wedding(18);
  await db.wedding.update({ where: { id: second.id }, data: { weddingDate: new Date('2035-04-18') } });
  await db.budgets.create({ data: {
    wedding_id: id, total_usd: 8000, allocations: { create: {
      category: 'Venue', amount_usd: 5000,
      expenses: { create: { note: 'Hall', deposit: true, booking_id: bookingId, spent_on: new Date(), amount_usd: 4800 } },
    } },
  } });
  await db.guests.create({ data: { wedding_id: second.id, name: 'Dara' } });
  await db.tasks.create({ data: { wedding_id: second.id, title: 'Flowers', due_on: new Date('2035-04-17') } });
  const page = await browser.newPage({ timezoneId: 'America/Los_Angeles' });
  await page.clock.setFixedTime(new Date('2035-04-17T18:00:00Z'));
  await page.context().addCookies([{ name: 'wm_session', value: customer, url: origin }]);
  page.setDefaultTimeout(12000);
  for (const locale of ['en', 'km']) {
    await page.route('**/api/weddings/*/budget', (route) => route.fulfill({ status: 503 }));
    await page.goto(origin + '/' + locale);
    const select = page.locator('.welcome select');
    await page.locator('.overview [role=alert]').waitFor();
    await page.unroute('**/api/weddings/*/budget');
    await page.route('**/api/weddings/*/budget', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 350));
      await route.continue();
    }, { times: 1 });
    await page.locator('.overview [role=alert] button').press('Enter');
    await select.selectOption(id);
    await page.locator('.overview-metrics').waitFor();
    const metrics = page.locator('.overview-metrics a');
    assert.deepEqual(await metrics.evaluateAll((links) => links.map((a) => a.getAttribute('href'))),
      ['/checklist', '/budget', '/guests', '/budget#payments'].map((suffix) => '/' + locale + '/weddings/' + id + suffix));
    assert.match(await metrics.first().innerText(), /Add your first task|បន្ថែមកិច្ចការដំបូង/);
    const charts = page.locator('.insights');
    assert.deepEqual(await charts.locator('.forecast dd').allTextContents(),
      ['USD 4,800.00', 'USD 900.00', 'USD 2,300.00']);
    assert.equal(await charts.locator('.reply-bar span').count(), 3);
    await charts.locator('a[href$="reply=PENDING"]').focus();
    assert.equal(await charts.locator('a:focus').count(), 1);
    assert.equal(await page.locator('.next-action').count(), 0);
    const preview = page.locator('.preview-price');
    await preview.locator('summary').click();
    for (const [price, result] of [['500', 'USD 1,800.00'], ['2300.01', '−USD 0.01']]) {
      await preview.locator('input').fill(price);
      assert.equal(await preview.locator('output').textContent(), result);
    }
    await preview.locator('input').fill('-1');
    assert.equal(await preview.locator('input').getAttribute('aria-invalid'), 'true');
    await preview.locator('button').click();
    assert.equal(await preview.locator('output').textContent(), '');
    const saved = await db.expenses.findFirstOrThrow({ where: { booking_id: bookingId } });
    assert.equal(saved.amount_usd.toFixed(2), '4800.00');
    assert.equal(saved.deposit, true);
    assert.equal(await db.expenses.count({ where: { booking_id: bookingId } }), 1);
    assert.equal(await db.bookings.count({ where: { events: { wedding_id: id } } }), 1);
    for (const width of [320, 390, 1366]) {
      await page.setViewportSize({ width, height: 800 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), locale + width);
    }
    await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; });
    for (const width of [390, 1366]) {
      await page.setViewportSize({ width, height: 850 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'zoom ' + locale + width);
    }
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    const date = page.locator('.date-details a');
    assert.equal(await date.getAttribute('href'), '/' + locale + '/weddings/' + id);
    await select.selectOption(second.id);
    assert.match(await page.locator('.next-action').innerText(), /Flowers/);
    assert.equal(await page.locator('.forecast').count(), 0);
    assert.match(await page.locator('.countdown strong').innerText(), /Today|ថ្ងៃនេះ/);
  }
  await page.goto(origin + '/en/catalog?view=packages&compare=' + packageId);
  await page.locator('.shortlist button').click();
  await page.locator('.shortlist a').waitFor();
  await page.goto(origin + '/km/catalog?view=packages');
  await page.locator('.shortlist a').click();
  await page.locator('.compare table').waitFor();
  assert.equal(new URL(page.url()).searchParams.get('compare'), packageId);
  await page.locator('.shortlist button').click();
  await page.locator('.shortlist a').waitFor({ state: 'detached' });
  console.log('Dashboard passed in English and Khmer.');
} finally {
  await browser.close();
  await cleanup();
}
