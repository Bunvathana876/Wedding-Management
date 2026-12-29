import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { bookingFixtures } from './booking-fixtures.mjs';

const { session, catalog, event, cleanup, users, marker } = bookingFixtures();
const origin = process.env.WEB_ORIGIN;
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
const errors = [];
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
async function pageFor(role, width) {
  const page = await browser.newPage({ viewport: { width, height: 930 }, timezoneId: 'America/Los_Angeles' });
  page.setDefaultTimeout(9000);
  page.on('pageerror', (error) => errors.push(error.message));
  await page.context().addCookies([{ name: 'wm_session', value: await session(role), url: origin }]);
  return page;
}
async function fits(page, stage) {
  if (process.env.BOOKING_SCREEN_DIR)
    await page.screenshot({ path: process.env.BOOKING_SCREEN_DIR + '/' + stage + '.png', fullPage: true });
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    stage + ' exceeds the viewport',
  );
}
try {
  const customer = await pageFor('CUSTOMER', 375);
  const admin = await pageFor('ADMIN', 1300);
  const { packageId, resourceId } = await catalog();
  await event(users[0]);
  await customer.goto(origin + '/en');
  await customer.getByRole('link', { name: 'Book a service', exact: true }).click();
  await customer.locator('[name="q"]').fill('Wedding music ' + marker);
  await button(customer, 'Search').click();
  await customer.getByRole('link', { name: 'Request booking', exact: true }).click();
  await button(customer, 'Send request').waitFor();
  assert.equal(customer.url(), origin + '/en/bookings?package=' + packageId);
  await customer.locator('.service-summary').getByRole('link', { name: 'Service' }).click();
  assert.equal(customer.url(), origin + '/en/catalog/packages/' + packageId);
  await customer.getByRole('link', { name: 'Request booking' }).click();
  await customer.getByRole('link', { name: 'ខ្មែរ' }).click();
  await button(customer, 'ផ្ញើសំណើ').waitFor();
  assert.ok(customer.url().includes('/km/bookings?package=' + packageId));
  assert.equal(await customer.locator('[name="startsAt"]').inputValue(), '2035-04-01T09:00');
  await customer.locator('[name="endsAt"]').fill('2035-04-01T11:30');
  await fits(customer, 'request');
  await button(customer, 'ផ្ញើសំណើ').click();
  await customer.getByRole('article').getByText('បានស្នើ', { exact: true }).waitFor();
  await customer
    .getByRole('article')
    .getByText('ភ្លេងការ ' + marker, { exact: true })
    .waitFor();
  assert.equal(new URL(customer.url()).searchParams.get('view'), 'pending');
  await customer.getByRole('link', { name: 'English' }).click();
  await customer.getByRole('button', { name: 'Pending 1', pressed: true }).waitFor();
  await customer.getByText('Your request is waiting for an administrator to review it.').waitFor();
  await customer.getByRole('searchbox').fill('ភ្លេងការ ' + marker);
  await customer.getByText('Matching bookings · 1').waitFor();
  await customer.getByRole('searchbox').fill('missing-' + marker);
  await customer.getByText('Matching bookings · 0').waitFor();
  await button(customer, 'Clear filters').click();
  await customer.locator('.booking-card').waitFor();
  await customer.goto(origin + '/en');
  const summary = customer.locator('.pending-service').filter({ hasText: marker });
  await summary.getByText('Requested', { exact: true }).waitFor();
  assert.match(await summary.innerText(), /09:00 – 11:30/);
  await fits(customer, 'pending-dashboard');
  await admin.goto(origin + '/en');
  await admin.getByRole('link', { name: 'Review bookings' }).click();
  const card = admin.getByRole('article').filter({ hasText: 'Wedding music ' + marker });
  await admin.getByRole('searchbox').fill('WEDDING MUSIC ' + marker);
  await admin.getByLabel('Booking order').selectOption('time');
  await admin.getByText('Matching bookings · 1').waitFor();
  await button(card, 'Start verification').click();
  await card.locator('.booking-status.VERIFYING').waitFor();
  await customer.evaluate(() => window.dispatchEvent(new Event('focus')));
  await summary.getByText('Verifying', { exact: true }).waitFor();
  await summary.click();
  await customer.locator('.booking-card:focus[data-state="VERIFYING"]').waitFor();
  await customer.getByRole('link', { name: 'ខ្មែរ' }).click();
  await customer.locator('.booking-card[data-state="VERIFYING"]').waitFor();
  assert.equal(new URL(customer.url()).searchParams.get('view'), 'pending');
  await button(card, 'Check availability').click();
  await card.locator('input[name="priceUsd"]').fill('235.50');
  await card.getByRole('checkbox').check();
  await fits(admin, 'verify');
  await button(card, 'Send offer').click();
  await card.getByText('Offer ready', { exact: true }).waitFor();
  await customer.evaluate(() => window.dispatchEvent(new Event('focus')));
  await button(customer, 'យល់ព្រម និងបញ្ជាក់ការកក់').waitFor();
  await customer.getByRole('article').getByText('USD 235.50', { exact: true }).waitFor();
  await fits(customer, 'offer');
  await button(customer, 'យល់ព្រម និងបញ្ជាក់ការកក់').click();
  await customer.getByRole('article').getByText('បានបញ្ជាក់', { exact: true }).waitFor();
  await customer.getByRole('link', { name: 'English' }).click();
  await customer.getByRole('article').getByText('Confirmed', { exact: true }).waitFor();
  await customer.getByRole('article').getByText('Status history', { exact: true }).click();
  assert.equal(await customer.locator('article ol li').count(), 4);
  assert.match(await customer.locator('.booking-time').innerText(), /09:00 – 11:30/);
  assert.equal(
    await customer
      .getByRole('article')
      .getByText('Ensemble ' + marker)
      .count(),
    0,
  );
  assert.equal(await button(customer, 'Cancel request').count(), 0);
  await fits(customer, 'confirmed');
  await button(customer, 'Pending 0').click();
  await customer.getByText('No pending service bookings.').waitFor();
  assert.equal(await customer.locator('.booking-card').count(), 0);
  await button(customer, 'Active 1').click();
  await customer.locator('.booking-card[data-state="CONFIRMED"]').waitFor();
  await customer.goto(origin + '/en');
  await customer.getByRole('link', { name: 'Pending bookings · 0' }).waitFor();
  assert.equal(await customer.locator('.pending-service').count(), 0);
  await admin.setViewportSize({ width: 375, height: 890 });
  await button(admin, 'Unavailable times').click();
  await admin.locator('[name="resourceId"]').selectOption(resourceId);
  await admin.locator('[name="startsAt"]').fill('2035-04-02T11:00');
  await admin.locator('[name="endsAt"]').fill('2035-04-02T12:00');
  await admin.locator('[name="reason"]').fill('Maintenance ' + marker);
  await button(admin, 'Block time').click();
  const block = admin.getByRole('article').filter({ hasText: 'Maintenance ' + marker });
  await block.waitFor();
  await fits(admin, 'blocked');
  admin.once('dialog', (dialog) => dialog.accept());
  await button(block, 'Release time').click();
  await block.waitFor({ state: 'hidden' });
  await admin.getByRole('link', { name: 'ខ្មែរ' }).click();
  await admin
    .getByRole('article')
    .filter({ hasText: marker })
    .getByText('បានបញ្ជាក់', { exact: true })
    .waitFor();
  await fits(admin, 'admin-km');
  assert.deepEqual(errors, []);
  console.log(
    'Booking browser passed: bilingual request, verification, offer, confirmation, history and manual blocks.',
  );
} finally {
  await browser.close();
  await cleanup();
}
