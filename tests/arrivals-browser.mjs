import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { sprint5Fixtures } from './sprint5-fixtures.mjs';

const { setup, wedding, call, cleanup } = sprint5Fixtures();
const origin = process.env.WEB_ORIGIN;
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
try {
  const { customer } = await setup();
  for (const locale of ['en', 'km']) {
    const { id } = await wedding(20);
    const path = 'weddings/' + id + '/guests';
    const { guests } = await call(customer, path, 'POST', { name: 'Sokha' }, 201);
    await call(customer, path + '/tables', 'POST', { name: 'Family', capacity: 1 }, 201);
    const { token } = await call(customer, path + '/' + guests[0].id + '/invitation', 'POST',
      { expiresAt: new Date(Date.now() + 86400000).toISOString() }, 201);
    await call(null, 'rsvp/respond', 'POST', { token, response: 'ATTENDING' });
    if (locale === 'km') {
      const { tables } = await call(customer, path);
      await call(customer, path + '/' + guests[0].id + '/seat', 'PATCH', { tableId: tables[0].id });
    }
    const page = await browser.newPage({ viewport: { width: 390, height: 840 } });
    page.setDefaultTimeout(12000);
    await page.goto(origin + '/' + locale + '/rsvp#' + token);
    await page.locator('.entry-pass button').click();
    if (locale === 'km') await page.locator('.entry-pass strong').filter({ hasText: 'Family' }).waitFor();
    const png = await page.locator('.entry-pass canvas').evaluate((canvas) => canvas.toDataURL());
    await page.context().addCookies([{ name: 'wm_session', value: customer, url: origin }]);
    await page.goto(origin + '/' + locale + '/' + path);
    await page.locator('.seating summary').click();
    await page.locator('.floor-switch button').last().click();
    assert.match(await page.locator('.floor-table').innerText(), /Family/);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const table = page.locator('.floor-table');
    await table.evaluate((node) => node.scrollIntoView({ block: 'center' }));
    const box = await table.boundingBox();
    await page.mouse.move(box.x + 50, box.y + 50);
    await page.mouse.down();
    await page.mouse.move(box.x + 90, box.y + 80, { steps: 4 });
    const saved = page.waitForResponse((r) => r.url().includes('/tables/') && r.request().method() === 'PATCH');
    await page.mouse.up();
    assert.ok((await saved).ok());
    assert.ok((await call(customer, path)).tables[0].x_pct > 0);
    await page.locator('.floor-switch button').first().click();
    await page.locator('.seat-grid').waitFor();
    const panel = page.locator('.arrivals');
    await panel.locator('summary').click();
    const camera = panel.locator('button').first();
    await page.evaluate(() => {
      navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Denied', 'NotAllowedError'); };
    });
    await camera.click();
    await panel.locator('[role=alert]').waitFor();
    await panel.locator('input').fill('Sokha');
    page.once('dialog', (dialog) => dialog.dismiss());
    await panel.locator('button').last().click();
    assert.equal((await call(customer, path)).guests[0].arrivedAt, null);
    await camera.click();
    await page.evaluate((source) => {
      navigator.mediaDevices.getUserMedia = async () => {
        const image = new Image();
        image.src = source;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 640;
        const stream = canvas.captureStream(15);
        const draw = () => {
          canvas.getContext('2d').drawImage(image, 0, 0, 640, 640);
          if (stream.active) requestAnimationFrame(draw);
        };
        draw();
        return stream;
      };
    }, png);
    await camera.click();
    await panel.locator('[role=status]').waitFor();
    assert.match(await panel.locator('[role=status]').innerText(), /Sokha/);
    if (locale === 'km') {
      await page.locator('.floor-switch button').last().click();
      assert.equal(await table.getAttribute('aria-current'), 'true');
    } else assert.match(await panel.locator('[role=status]').innerText(), /Needs a seat/);
    await camera.click();
    await panel.locator('[role=status]').filter({ hasText: /Already checked in|បានមកដល់រួចហើយ/ }).waitFor();
    assert.match(await panel.locator('summary').innerText(), /[1១] \/ [1១]/);
    await page.route('**/guests/arrivals', (route) => route.abort());
    await camera.click();
    await panel.locator('.arrival-fallback button').waitFor();
    assert.equal(await panel.locator('[role=status]').count(), 0);
    assert.match(await panel.locator('summary').innerText(), /[1១] \/ [1១]/);
    page.once('dialog', (dialog) => dialog.accept('Incorrect check-in'));
    await panel.getByRole('button', { name: /Undo arrival|កែការមកដល់/ }).click();
    await panel.locator('summary').filter({ hasText: /[0០] \/ [1១]/ }).waitFor();
    await page.close();
  }
  console.log('Bilingual QR scan, blocked camera and cancelled manual lookup passed.');
} finally {
  await browser.close();
  await cleanup();
}
