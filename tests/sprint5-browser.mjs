import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { sprint5Fixtures } from './sprint5-fixtures.mjs';

const { setup, wedding, marker, cleanup } = sprint5Fixtures();
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
const origin = process.env.WEB_ORIGIN;
const errors = [];
async function open(token, width) {
  const page = await browser.newPage({ viewport: { width, height: 960 }, timezoneId: 'America/Los_Angeles' });
  page.setDefaultTimeout(9000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.context().addCookies([{ name: 'wm_session', value: token, url: origin }]);
  return page;
}
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const link = (scope, name) => scope.getByRole('link', { name, exact: true });
const text = (scope, value) => scope.getByText(value, { exact: true });
async function fits(page, name) {
  if (process.env.SPRINT5_SCREEN_DIR)
    await page.screenshot({ path: process.env.SPRINT5_SCREEN_DIR + '/' + name + '.png', fullPage: true });
  assert.ok(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        Array.from(document.querySelectorAll('dialog[open]')).every(
          (d) => d.scrollWidth <= d.clientWidth + 1,
        ),
    ),
    name + ' exceeds viewport',
  );
}
try {
  const accounts = await setup();
  const { id, bookingId } = await wedding(21, true);
  const owner = await open(accounts.customer, 1320);
  const staff = await open(accounts.admin, 375);
  const dialog = owner.getByRole('dialog');
  const field = (name) => dialog.locator('[name="' + name + '"]');
  const save = async (label = 'Save changes') => {
    await button(dialog, label).click();
    await dialog.waitFor({ state: 'hidden' });
  };
  await owner.goto(origin + '/en/weddings/' + id);
  await owner.getByRole('link', { name: /Budget & expenses/ }).click();
  await button(owner, 'Set budget').click();
  await field('totalUsd').fill('1000');
  await save();
  await button(owner, 'Add category').click();
  await field('category').fill('Music');
  await field('amountUsd').fill('200');
  await save();
  await button(owner, 'Add category').click();
  await field('category').fill('Catering');
  await field('amountUsd').fill('850');
  await save();
  await text(owner, 'Your planned categories exceed the total budget.').waitFor();
  await button(owner, 'Add expense').click();
  await field('allocationId').selectOption({ label: 'Music' });
  await field('note').fill('Music deposit');
  await field('spentOn').fill('2024-02-29');
  await field('amountUsd').fill('100.10');
  await field('bookingId').selectOption(bookingId);
  await field('deposit').check();
  await save();
  await text(owner, 'USD 899.90').waitFor();
  assert.deepEqual(await owner.locator('.payment-totals dd').allTextContents(), [
    'USD 100.10',
    'USD 100.10',
    'USD 51.15',
  ]);
  await text(owner, 'Deposit').waitFor();
  await text(owner, '29 February 2024').waitFor();
  await owner
    .locator('.expense-link')
    .getByText(/Wedding music/)
    .waitFor();
  await fits(owner, 'budget');
  await owner.setViewportSize({ width: 375, height: 850 });
  await link(owner, 'ខ្មែរ').click();
  await button(owner, 'បន្ថែមចំណាយ').click();
  await field('note').fill('មុខម្ហូប');
  await field('amountUsd').fill('900');
  await fits(owner, 'km-dialog');
  await save('រក្សាទុកការផ្លាស់ប្តូរ');
  await text(owner, 'ចំណាយដែលបានកត់ត្រាលើសថវិកាសរុប។').waitFor();
  await fits(owner, 'km-budget');
  const food = owner.locator('.budget-expenses article').filter({ hasText: 'មុខម្ហូប' });
  await button(food, 'កែប្រែ').click();
  await field('amountUsd').fill('800');
  await save('រក្សាទុកការផ្លាស់ប្តូរ');
  await text(owner, 'USD 99.90').waitFor();
  await button(food, 'លុប').click();
  await save('លុប');
  await text(owner, 'USD 899.90').waitFor();
  await owner.locator('.agreed-summary a').click();
  const card = owner.getByRole('article').filter({ hasText: marker });
  const ask = async (reason) => {
    await text(card, 'ស្នើសុំបោះបង់ការកក់').click();
    await card.locator('[name="reason"]').fill(reason);
    await button(card, 'ផ្ញើសំណើបោះបង់ការកក់').click();
    await text(card, 'សំណើបោះបង់កំពុងរង់ចាំការពិនិត្យ').waitFor();
  };
  await ask('កែប្រែកាលបរិច្ឆេទ');
  await fits(owner, 'km-pending');
  await staff.goto(origin + '/en/admin/bookings');
  const queue = staff.getByRole('button', { name: /^Cancellations/ });
  await queue.click();
  const review = staff.getByRole('article').filter({ hasText: marker });
  await text(review, 'កែប្រែកាលបរិច្ឆេទ').waitFor();
  await review.locator('summary').filter({ hasText: 'Reject cancellation' }).click();
  await review.locator('[name="note"]').fill('Please confirm the new date');
  await fits(staff, 'reject');
  await button(review, 'Reject cancellation').click();
  await staff.locator('.booking-notice').getByText('Cancellation rejected', { exact: true }).waitFor();
  await owner.reload();
  await text(card, 'Please confirm the new date').waitFor();
  await ask('Confirmed new date');
  await link(staff, 'ខ្មែរ').click();
  await staff.getByRole('button', { name: /^សំណើបោះបង់/ }).click();
  await text(review, 'Confirmed new date').waitFor();
  await fits(staff, 'km-approve');
  staff.once('dialog', (d) => d.accept());
  await button(review, 'យល់ព្រមឱ្យបោះបង់').click();
  await staff.locator('.booking-notice').waitFor();
  await link(owner, 'English').click();
  await owner.getByRole('button', { name: /^History/ }).click();
  await text(card, 'Cancellation approved').waitFor();
  await text(card, 'Cancellation rejected').waitFor();
  await owner.goto(origin + '/en/weddings/' + id + '/budget');
  await text(owner, 'USD 899.90').waitFor();
  await owner
    .locator('.expense-link')
    .getByText(/Cancelled/)
    .waitFor();
  assert.deepEqual(await owner.locator('.agreed-summary dd').allTextContents(), ['USD 0.00', 'USD 0.00']);
  await fits(owner, 'after-approval');
  assert.deepEqual(errors, []);
  console.log(
    'Sprint 5 browser passed: bilingual expense editing, budget warnings, rejection, reapplication, approval and retained spending.',
  );
} finally {
  await browser.close();
  await cleanup();
}
