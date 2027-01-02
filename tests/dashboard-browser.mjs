import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { sprint5Fixtures } from './sprint5-fixtures.mjs';

const { db, setup, wedding, cleanup } = sprint5Fixtures();
const origin = process.env.WEB_ORIGIN;
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
try {
  const { customer } = await setup();
  const { id } = await wedding(17);
  const second = await wedding(18);
  await db.wedding.update({ where: { id: second.id }, data: { weddingDate: new Date('2035-04-18') } });
  const page = await browser.newPage({ timezoneId: 'America/Los_Angeles' });
  await page.clock.setFixedTime(new Date('2035-04-17T18:00:00Z'));
  await page.context().addCookies([{ name: 'wm_session', value: customer, url: origin }]);
  page.setDefaultTimeout(12000);
  for (const locale of ['en', 'km']) {
    await page.goto(origin + '/' + locale);
    const select = page.locator('.welcome select');
    await select.selectOption(id);
    await page.locator('.overview-metrics').waitFor();
    const metrics = page.locator('.overview-metrics a');
    assert.deepEqual(await metrics.evaluateAll((links) => links.map((a) => a.getAttribute('href'))),
      ['/checklist', '/budget', '/guests', '/budget#payments'].map((suffix) => '/' + locale + '/weddings/' + id + suffix));
    assert.match(await metrics.first().innerText(), /Add your first task|បន្ថែមកិច្ចការដំបូង/);
    const date = page.locator('.date-details a');
    assert.equal(await date.getAttribute('href'), '/' + locale + '/weddings/' + id);
    await select.selectOption(second.id);
    assert.match(await page.locator('.countdown strong').innerText(), /Today|ថ្ងៃនេះ/);
  }
  console.log('Dashboard passed in English and Khmer.');
} finally {
  await browser.close();
  await cleanup();
}
