import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { sprint5Fixtures } from './sprint5-fixtures.mjs';

// Each scenario uses new identities and an isolated service. Keep the second
// customer's tab open while the first customer confirms, as in the live demo.
const origin = process.env.WEB_ORIGIN;
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
const errors = [];
const button = (p, name) => p.getByRole('button', { name, exact: true });
const labels = {
  en: {
    accept: 'Accept and confirm',
    occupied: 'Time unavailable',
    confirmed: 'Confirmed',
    conflict: 'This time is no longer available. Choose another time or contact the shop.',
    request: 'Send cancellation request',
    approve: 'Approve cancellation',
    pending: 'Cancellation pending',
  },
  km: {
    accept: 'យល់ព្រម និងបញ្ជាក់ការកក់',
    occupied: 'ពេលនេះមិនទំនេរ',
    confirmed: 'បានបញ្ជាក់',
    conflict: 'ពេលនេះលែងទំនេរហើយ។ សូមជ្រើសពេលផ្សេង ឬទាក់ទងហាង។',
    request: 'ផ្ញើសំណើបោះបង់ការកក់',
    approve: 'យល់ព្រមឱ្យបោះបង់',
    pending: 'សំណើបោះបង់កំពុងរង់ចាំការពិនិត្យ',
  },
};
async function rehearse(language) {
  const fixture = sprint5Fixtures();
  const { setup, call, users, event, db, cleanup } = fixture;
  const pages = [];
  const t = labels[language];
  async function open(token, width, path) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      timezoneId: 'America/Los_Angeles',
    });
    pages.push(page);
    page.setDefaultTimeout(10000);
    page.on('pageerror', (error) => errors.push(error.message));
    await page.context().addCookies([{ name: 'wm_session', value: token, url: origin }]);
    await page.goto(origin + '/' + language + '/' + path);
    assert.equal(await page.locator('html').getAttribute('lang'), language);
    return page;
  }
  const expectStatus = (p, name) => p.locator('.booking-status').filter({ hasText: name }).first().waitFor();
  try {
    const { customer, other, admin, resourceId, packageId } = await setup();
    const ids = [];
    for (const [userId, token] of [
      [users[0], customer],
      [users[2], other],
    ]) {
      const data = await event(userId, 17);
      const { id } = await call(
        token,
        'bookings',
        'POST',
        {
          ...data,
          endsAt: '2035-04-17T04:30:00Z',
          packageId,
        },
        201,
      );
      const path = 'admin/bookings/' + id;
      await call(admin, path + '/verify', 'POST', {});
      await call(admin, path + '/offer', 'POST', { resourceId, priceUsd: '151.25', shopVerified: true });
      ids.push(id);
    }
    const first = await open(customer, 1280, 'bookings');
    const second = await open(other, 375, 'bookings');
    await button(second, t.accept).waitFor();
    await button(first, t.accept).click();
    await expectStatus(first, t.confirmed);
    const conflict = second.waitForResponse((r) => r.url().endsWith('/' + ids[1] + '/accept'));
    await button(second, t.accept).click();
    assert.equal((await conflict).status(), 409);
    await second.getByRole('alert').filter({ hasText: t.conflict }).waitFor();
    await expectStatus(second, t.occupied);
    assert.equal(await button(second, t.accept).count(), 0);
    assert.equal(await second.locator('.booking-card a[href^="mailto:"]').count(), 0);
    await first.locator('.cancel-ask summary').click();
    await first.locator('textarea[name="reason"]').fill('ផ្លាស់ប្តូរថ្ងៃ · Change of date');
    await button(first, t.request).click();
    await first.getByText(t.pending, { exact: true }).waitFor();
    await second.reload();
    await expectStatus(second, t.occupied);
    assert.equal(await button(second, t.accept).count(), 0);
    assert.ok(await second.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const staff = await open(admin, 768, 'admin/bookings');
    const pending = staff
      .locator('.booking-card')
      .filter({ hasText: fixture.marker })
      .filter({ hasText: 'Change of date' });
    staff.once('dialog', (d) => d.accept());
    const approved = staff.waitForResponse((r) => r.url().endsWith('/decision'));
    await button(pending, t.approve).click();
    assert.equal((await approved).status(), 200);
    await second.reload();
    await button(second, t.accept).click();
    await expectStatus(second, t.confirmed);
    const reservations = await db.resource_reservations.findMany({ where: { resource_id: resourceId } });
    assert.deepEqual(
      reservations.map((r) => r.booking_id),
      [ids[1]],
    );
    const quotes = await db.bookings.findMany({ where: { id: { in: ids } } });
    assert.deepEqual(
      ids.map((id) => quotes.find((row) => row.id === id).status),
      ['CANCELLED', 'CONFIRMED'],
    );
    console.log(
      language + ' passed: stale offer, conflict, pending cancellation, release and second confirmation.',
    );
  } finally {
    await Promise.all(pages.map((p) => p.close()));
    await cleanup();
  }
}
try {
  for (const language of ['km', 'en']) await rehearse(language);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
