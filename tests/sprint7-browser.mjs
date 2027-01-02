import { chromium } from 'playwright';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sprint5Fixtures } from './sprint5-fixtures.mjs';
import { localOnly, mail } from './recovery-fixture.mjs';

localOnly();
const { db, setup, wedding, call, cleanup, marker, users } = sprint5Fixtures();
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
const origin = process.env.WEB_ORIGIN;
const errors = [];
const button = (p, name) => p.getByRole('button', { name, exact: true });
const link = (p, name) => p.getByRole('link', { name, exact: true });
const field = (p, name) => p.locator('[name="' + name + '"]');
async function page(width, session) {
  const p = await browser.newPage({ viewport: { width, height: 920 }, timezoneId: 'America/Los_Angeles' });
  p.setDefaultTimeout(7000);
  p.on('pageerror', (e) => errors.push(e.message));
  if (session) await p.context().addCookies([{ name: 'wm_session', value: session, url: origin }]);
  return p;
}
async function check(p, stage) {
  assert.equal(await p.locator('html').getAttribute('lang'), stage.endsWith('km') ? 'km' : 'en');
  const issues = await p.evaluate(() => {
    const problems = [];
    if (document.documentElement.scrollWidth > innerWidth) problems.push('viewport overflow');
    if (document.querySelectorAll('main h1').length !== 1) problems.push('missing page heading');
    for (const el of document.querySelectorAll('input, select, textarea')) {
      if (!el.labels?.length && !el.getAttribute('aria-label')) problems.push('unlabeled ' + el.name);
    }
    for (const el of document.querySelectorAll('a,button')) {
      if (!el.textContent.trim() && !el.getAttribute('aria-label')) problems.push('unnamed control');
    }
    return problems;
  });
  assert.deepEqual(issues, [], stage);
  if (process.env.SPRINT7_SCREEN_DIR)
    await p.screenshot({ path: process.env.SPRINT7_SCREEN_DIR + '/' + stage + '.png', fullPage: true });
}
try {
  const { admin, manager, customer } = await setup();
  const { id } = await wedding(19, true);
  await call(customer, 'weddings/' + id + '/tasks', 'POST', { title: 'Private task', completed: true }, 201);
  const staff = await page(1320, admin),
    viewer = await page(375, manager),
    owner = await page(768, customer);
  await staff.goto(origin + '/en/reports');
  await staff.getByText('Orchid ' + marker, { exact: true }).waitFor();
  await staff.getByText('Current workload', { exact: true }).waitFor();
  await staff.locator('.gov-trend button[aria-pressed]').click();
  assert.match(await staff.locator('.gov-trend tbody th').first().innerText(), /^\d{4}-\d{2}$/);
  assert.ok(await staff.locator('.trend-bars i').count() >= 3);
  assert.match(await staff.locator('.gov-caption').innerText(), /Payments received are not tracked/);
  await check(staff, 'reports');
  await button(staff, 'Last 7 days').click();
  await staff.getByRole('button', { name: 'Last 7 days', pressed: true }).waitFor();
  const exportLink = link(staff, 'Export daily CSV');
  await exportLink.waitFor();
  const from = await field(staff, 'from').inputValue();
  const to = await field(staff, 'to').inputValue();
  assert.equal(Date.parse(to) - Date.parse(from), 6 * 86400000);
  const download = staff.waitForEvent('download');
  await exportLink.click();
  const file = await download;
  assert.equal(file.suggestedFilename(), 'bookings-' + from + '-' + to + '.csv');
  const csv = await readFile(await file.path(), 'utf8');
  assert.match(csv, /^\uFEFFDate,Requests,Ever confirmed,Cancelled(\r\n\d{4}-\d\d-\d\d,\d+,\d+,\d+)+$/);
  await field(staff, 'from').fill('2041-01-01');
  await field(staff, 'to').fill('2041-01-31');
  await button(staff, 'Apply').click();
  await staff.getByText('No matching records.', { exact: true }).first().waitFor();
  assert.equal(await exportLink.count(), 0);
  await viewer.goto(origin + '/km/reports');
  await viewer.getByText('អ័រគីដេ ' + marker, { exact: true }).waitFor();
  await viewer.locator('.gov-trend button[aria-pressed]').click();
  assert.match(await viewer.locator('.gov-trend tbody th').first().innerText(), /^\d{4}-\d{2}$/);
  assert.ok(await viewer.locator('.trend-bars i').count() >= 3);
  assert.match(await viewer.locator('.gov-caption').innerText(), /ប្រាក់ដែលបានទទួល/);
  assert.equal(await viewer.locator('.gov-work').count(), 0);
  await check(viewer, 'reports-km');
  assert.doesNotMatch(await viewer.locator('body').innerText(), /Private task|@example|ការងារបច្ចុប្បន្ន/);
  await viewer.goto(origin + '/en/admin/audit');
  await viewer.locator('main [role=alert]').waitFor();
  await owner.goto(origin + '/en');
  await owner.getByText(/Tasks complete.*100%/).waitFor();
  await link(owner, 'My account').click();
  await owner.getByRole('button', { name: /Presentation privacy/ }).click();
  assert.equal(await owner.locator('[data-private]').first().evaluate((el) => getComputedStyle(el).visibility), 'hidden');
  await owner.getByLabel('Appearance on this device').selectOption('dark');
  assert.notEqual(await owner.locator('html').evaluate((el) => getComputedStyle(el).filter), 'none');
  await owner.emulateMedia({ media: 'print' });
  assert.equal(await owner.locator('html').evaluate((el) => getComputedStyle(el).filter), 'none');
  await owner.emulateMedia({ media: 'screen' });
  await field(owner, 'displayName').fill('សុភា ' + marker);
  await owner.keyboard.press('Tab');
  assert.equal(await owner.evaluate(() => document.activeElement.name), 'preferredLocale');
  await field(owner, 'preferredLocale').selectOption('km');
  await button(owner, 'Save profile').click();
  await owner.waitForURL('**/km/account');
  await field(owner, 'displayName').waitFor();
  assert.equal(await field(owner, 'displayName').inputValue(), 'សុភា ' + marker);
  assert.equal(await owner.getByLabel('រូបរាងលើឧបករណ៍នេះ').inputValue(), 'dark');
  await owner.getByLabel('រូបរាងលើឧបករណ៍នេះ').selectOption('light');
  await owner.locator('html.presenting').waitFor();
  await owner.getByRole('button', { name: /ឯកជនភាពពេលបង្ហាញ/ }).click();
  await check(owner, 'account-km');
  const email = (await db.user.findUniqueOrThrow({ where: { id: users[0] } })).email;
  await link(staff, 'Customers').click();
  await field(staff, 'q').fill(email);
  await button(staff, 'Apply').click();
  await staff.getByText('Total 1 · Page 1', { exact: true }).waitFor();
  const dialog = staff.getByRole('dialog');
  await button(staff, 'Suspend').click();
  await dialog.waitFor();
  await staff.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await button(staff, 'Suspend').click();
  await button(dialog, 'Suspend').click();
  await button(staff, 'Activate').waitFor();
  assert.equal((await owner.request.get(origin + '/api/auth/me')).status(), 401);
  await staff.setViewportSize({ width: 375, height: 850 });
  await check(staff, 'customers');
  await button(staff, 'Activate').click();
  await button(dialog, 'Activate').click();
  await button(staff, 'Suspend').waitFor();
  await link(staff, 'Audit log').click();
  await field(staff, 'action').selectOption('account.suspended');
  await field(staff, 'id').fill(users[0]);
  await button(staff, 'Apply').click();
  await staff.getByText('Total 1 · Page 1', { exact: true }).waitFor();
  await staff.getByRole('heading', { name: 'Customer suspended' }).waitFor();
  await check(staff, 'audit');
  await link(staff, 'ខ្មែរ').click();
  await staff.getByRole('heading', { name: 'កំណត់ហេតុសវនកម្ម', exact: true }).waitFor();
  await staff.locator('.gov-entry').first().waitFor();
  await check(staff, 'audit-km');
  const anon = await page(375);
  const address = randomUUID() + '@example.test';
  const registered = await call(
    null,
    'auth/register',
    'POST',
    { email: address, password: 'First password 2345' },
    201,
  );
  users.push(registered.id);
  await anon.goto(origin + '/en');
  await link(anon, 'Forgot password?').click();
  await field(anon, 'email').fill(address);
  await button(anon, 'Request a reset link').click();
  await anon.getByText(/If the account is active/).waitFor();
  await check(anon, 'request');
  const url = await mail(address);
  const secret = new URL(url).hash.slice(1);
  const seen = [];
  anon.on('request', (r) => seen.push(r.url()));
  await anon.goto(url);
  await field(anon, 'password').waitFor();
  await link(anon, 'ខ្មែរ').click();
  await field(anon, 'confirm').waitFor();
  await check(anon, 'reset-km');
  for (const name of ['password', 'confirm']) await field(anon, name).fill('New password 9876');
  await button(anon, 'កំណត់ពាក្យសម្ងាត់ថ្មី').click();
  await anon.getByText(/បានផ្លាស់ប្តូរពាក្យសម្ងាត់/).waitFor();
  assert.ok(seen.every((u) => !u.includes(secret)));
  assert.ok(!anon.url().includes(secret));
  await anon.goto(origin + '/en');
  await field(anon, 'email').fill(address);
  await field(anon, 'password').fill('New password 9876');
  await anon.locator('#access form button').click();
  await link(anon, 'My account').waitFor();
  await link(anon, 'My account').click();
  await field(anon, 'preferredLocale').selectOption('km');
  await button(anon, 'Save profile').click();
  await anon.waitForURL('**/km/account');
  await button(anon, 'ចាកចេញ').click();
  await anon.waitForURL('**/km');
  await anon.goto(origin + '/en');
  await field(anon, 'email').fill(address);
  await field(anon, 'password').fill('New password 9876');
  await anon.locator('#access form button').click();
  await anon.waitForURL('**/km');
  await link(anon, 'គណនីរបស់ខ្ញុំ').waitFor();
  assert.deepEqual(errors, []);
  console.log(
    'Sprint 7 passed: bilingual reports, owner progress, customer controls, audit filters, recovery, language on login, heading, labels, keyboard and width checks.',
  );
} finally {
  await browser.close();
  await cleanup();
}
