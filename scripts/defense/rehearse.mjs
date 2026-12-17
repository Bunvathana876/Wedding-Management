import assert from 'node:assert/strict';
import { join } from 'node:path';

// Only invoked explicitly after the dedicated synthetic stack passes its starting checks.
export async function run({ pages, windows, project, view, read, mark }) {
  const { a, b, admin, manager, guest } = pages;
  const byName = (p, name) => p.getByRole('button', { name, exact: true });
  const capture = async (p, name) => {
    if (!process.env.DEFENSE_SCREEN_DIR) return;
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({
      path: join(process.env.DEFENSE_SCREEN_DIR, name + '.png'),
      fullPage: true,
      animations: 'disabled',
    });
  };
  const summary = async (count, cancelled, price) => {
    const report = await read('manager', 'reports/overview');
    const t = report.totals;
    assert.deepEqual(
      [t.requests, t.converted, t.cancelled, Number(t.agreedUsd)],
      [2, count, cancelled, price],
    );
    assert.equal(t.conversionRate, count * 50);
    assert.equal(t.cancellationRate, cancelled * 50);
  };
  const requestPath = project.slice(1);
  await capture(a, 'catalog');
  await view('a', 'km', project, '.plan-banner', 1280);
  await a
    .getByText(/Morning ceremony/)
    .first()
    .waitFor();
  await capture(a, 'schedule');
  await view('a', 'km', '/bookings', '.booking-card', 1100);
  await view('b', 'en', '/bookings', '.booking-card', 1100);
  await capture(a, 'offer');
  mark('Customer A confirms');
  await byName(a, 'យល់ព្រម និងបញ្ជាក់ការកក់').click();
  await a.locator('.booking-status.CONFIRMED').waitFor();
  await capture(a, 'confirmed');
  mark('Customer B sees a conflict');
  const conflict = b.waitForResponse((r) => r.url().endsWith('/accept'));
  await byName(b, 'Accept and confirm').click();
  assert.equal((await conflict).status(), 409);
  await b.getByText('Time unavailable', { exact: true }).waitFor();
  await b.locator('.booking-notice[role="alert"]').filter({ hasText: 'no longer available' }).waitFor();
  await capture(b, 'conflict');
  await summary(1, 0, 151.25);
  console.log('A confirmed, B received 409, 50% conversion and USD 151.25 agreed.');
  await view('manager', 'en', '/reports', '.gov-totals', 1280);
  await manager.getByText('$151.25', { exact: true }).waitFor();
  await capture(manager, 'report');
  await view('a', 'en', project + '/budget', '.budget-expenses article', 1280);
  await a.getByText('USD 899.90', { exact: true }).first().waitFor();
  const budget = await read('a', requestPath + '/budget');
  assert.deepEqual(
    [budget.spentUsd, budget.remainingUsd, budget.confirmedUsd],
    ['100.10', '899.90', '151.25'],
  );
  await capture(a, 'budget');
  await view('a', 'km', '/bookings', '.booking-status.CONFIRMED', 1100);
  await a.locator('.cancel-ask summary').click();
  await a.locator('textarea[name="reason"]').fill('ប្តូរថ្ងៃពិធី · New ceremony date');
  await byName(a, 'ផ្ញើសំណើបោះបង់ការកក់').click();
  await a.locator('.cancel-review').waitFor();
  assert.equal((await read('b', 'bookings'))[0].slotOccupied, true);
  await view('admin', 'km', '/admin/bookings', '.cancel-review', 1280);
  await admin.getByRole('button', { name: /^សំណើបោះបង់/ }).click();
  await admin.locator('.cancel-review').waitFor();
  await capture(admin, 'cancellation');
  mark('Administrator approves cancellation');
  admin.once('dialog', (d) => d.accept());
  await byName(admin, 'យល់ព្រមឱ្យបោះបង់').click();
  await admin.locator('.booking-notice[role="status"]').waitFor();
  await summary(1, 1, 0);
  const after = await read('a', requestPath + '/budget');
  assert.deepEqual([after.spentUsd, after.remainingUsd, after.confirmedUsd], ['100.10', '899.90', '0.00']);
  await b.reload();
  await byName(b, 'Accept and confirm').click();
  await b.locator('.booking-status.CONFIRMED').waitFor();
  await summary(2, 1, 151.25);
  console.log(
    'Approval released the slot, spending stayed intact and B confirmed. Conversion 100%, cancellation 50%.',
  );
  await view('guest', 'km', windows.find(([key]) => key === 'guest')[1], '.rsvp-options button', 480);
  await byName(guest, 'ខ្ញុំនឹងចូលរួម').click();
  await guest.locator('.rsvp-reply').waitFor();
  await capture(guest, 'rsvp');
  await view('a', 'en', project + '/guests', '.guest-row', 1280);
  assert.equal((await read('a', requestPath + '/guests')).counts.ATTENDING, 2);
  await a
    .locator('.guest-row')
    .filter({ hasText: 'Sophea' })
    .getByText('Attending', { exact: true })
    .waitFor();
  await view('a', 'km', project + '/checklist', '.task-check', 1100);
  assert.equal((await read('a', requestPath + '/tasks')).percent, 50);
  await a.locator('.task-row').filter({ hasText: 'Confirm flowers' }).locator('.task-check').click();
  await a.locator('.task-row.COMPLETED').filter({ hasText: 'Confirm flowers' }).waitFor();
  assert.equal((await read('a', requestPath + '/tasks')).percent, 100);
  await capture(a, 'checklist');
  await view('manager', 'km', '/reports', '.gov-totals', 1280);
  await manager.getByText('$151.25', { exact: true }).waitFor();
  await capture(manager, 'final-report');
  console.log('Anonymous Khmer RSVP, both attendees, checklist completion and manager report passed.');
}
