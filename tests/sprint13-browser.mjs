import { chromium } from 'playwright';
import { sprint5Fixtures } from './sprint5-fixtures.mjs';
import assert from 'node:assert/strict';
import { localOnly } from './recovery-fixture.mjs';
import { join } from 'node:path';

localOnly();
const { db, users, setup, wedding, call, cleanup } = sprint5Fixtures();
const origin = process.env.WEB_ORIGIN;
const screenshots = process.env.SPRINT13_SCREEN_DIR;
const axePath = process.env.AXE_PATH || 'node_modules/axe-core/axe.min.js';
const widths = [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920];
const issues = [];
let checks = 0,
  scans = 0;
async function verify(page, label) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    const problems = await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const found = [];
      if (document.documentElement.scrollWidth > innerWidth)
        found.push('page width ' + document.documentElement.scrollWidth);
      if (document.querySelectorAll('main h1').length !== 1)
        found.push('missing or duplicate primary heading');
      for (const el of document.querySelectorAll(
        'h1,h2,h3,h4,button,a,select,input,textarea,summary,dialog[open]',
      )) {
        if (!el.getClientRects().length || el.matches('.skip')) continue;
        const rect = el.getBoundingClientRect();
        if (rect.right > innerWidth + 1 || rect.left < -1)
          found.push('outside viewport ' + el.tagName + '.' + el.className);
        if (
          el.matches('h1,h2,h3,h4,button,summary') &&
          el.scrollHeight > el.clientHeight + 2 &&
          getComputedStyle(el).overflowY === 'hidden'
        )
          found.push('cropped ' + el.tagName + '.' + el.className);
      }
      return [...new Set(found)];
    });
    if (problems.length) issues.push({ label, width, problems });
    checks++;
    if ([375, 1440].includes(width)) {
      const violations = await page.evaluate(async () => {
        const result = await window.axe.run({
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
        });
        return result.violations.map((v) => [
          v.id,
          ...v.nodes.slice(0, 3).map((node) => [node.target, node.failureSummary]),
        ]);
      });
      if (violations.length) issues.push({ label, width, violations });
      scans++;
    }
  }
}
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
try {
  const accounts = await setup();
  const { id, interval } = await wedding(21, true);
  await db.user.update({ where: { id: users[0] }, data: { displayName: 'Sokha' } });
  await db.wedding.update({
    where: { id },
    data: {
      name: 'Our garden wedding',
      partnerOne: 'Sokha',
      partnerTwo: 'Dara',
      location: 'Kampot',
      notes: null,
      weddingDate: new Date('2035-04-21'),
    },
  });
  await db.events.update({
    where: { id: interval.eventId },
    data: { name: 'Tea ceremony', description: null },
  });
  await db.tasks.createMany({
    data: ['Visit the venue', 'Choose flowers', 'Send invitations'].map((title, i) => ({
      wedding_id: id,
      title,
      completed_at: i ? null : new Date(),
      due_on: new Date('2035-03-0' + (i + 1)),
    })),
  });
  await db.budgets.create({
    data: {
      wedding_id: id,
      total_usd: 5000,
      allocations: {
        create: [
          {
            category: 'Flowers',
            amount_usd: 800,
            expenses: {
              create: { amount_usd: 300, note: 'Bouquet deposit', spent_on: new Date('2026-11-22') },
            },
          },
          {
            category: 'Venue',
            amount_usd: 3000,
            expenses: {
              create: { note: 'Venue deposit', amount_usd: 1500, spent_on: new Date('2026-10-15') },
            },
          },
        ],
      },
    },
  });
  const guests = await db.guests.createManyAndReturn({
    data: ['សុភា', 'Sophea', 'Vichea'].map((name) => ({ name, wedding_id: id })),
  });
  const project = 'weddings/' + id;
  const group = await call(accounts.customer, project + '/guests');
  const { token } = await call(
    accounts.customer,
    project + '/guests/' + guests[0].id + '/invitation',
    'POST',
    { expiresAt: new Date(Date.now() + 86400000).toISOString() },
    201,
    group.revision,
  );
  await call(null, 'rsvp/respond', 'POST', { token, response: 'ATTENDING' }, 200);
  const photoShop = '20000000-0000-4000-8000-000000000200';
  const photoPackage = '20000000-0000-4000-8000-000000000400';
  assert.ok(
    await db.packages.findUnique({ where: { id: photoPackage } }),
    'The UI suite needs the sample catalog. Run SEED_CATALOG=1 npm run seed on the test database.',
  );
  const request = await call(
    accounts.customer,
    'bookings',
    'POST',
    { ...interval, packageId: photoPackage },
    201,
  );
  const routes = {
    customer: {
      dashboard: '',
      wedding: project,
      guests: project + '/guests',
      checklist: project + '/checklist',
      budget: project + '/budget',
      bookings: 'bookings',
      pending: 'bookings?view=pending',
      account: 'account',
      request: 'bookings?package=' + accounts.packageId,
    },
    admin: {
      reports: 'reports',
      catalog: 'admin/catalog',
      customers: 'admin/customers',
      bookings: 'admin/bookings',
      audit: 'admin/audit',
    },
    manager: { reports: 'reports' },
    public: {
      rsvp: 'rsvp#' + token,
      recover: 'recover',
      reset: 'recover#' + 'a'.repeat(64),
      home: '',
      registration: '#register',
      directory: 'catalog',
      services: 'catalog?view=packages',
      shop: 'catalog/shops/' + photoShop,
      package: 'catalog/packages/' + photoPackage,
    },
  };
  for (const [role, paths] of Object.entries(routes)) {
    const page = await browser.newPage();
    await page.route('**/*', (route) => {
      const host = new URL(route.request().url()).origin;
      if (host === origin) return route.continue();
      issues.push({ role, external: host });
      return route.abort();
    });
    if (accounts[role])
      await page.context().addCookies([{ name: 'wm_session', value: accounts[role], url: origin }]);
    page.setDefaultTimeout(6000);
    page.on('pageerror', (e) => issues.push({ role, error: e.message }));
    await page.addInitScript({ path: axePath });
    for (const [name, path] of Object.entries(paths)) {
      for (const locale of ['en', 'km']) {
        const label = role + '-' + name + '-' + locale;
        const width = locale === 'km' ? 390 : 1440;
        await page.setViewportSize({ width, height: 900 });
        const suffix = path && !path.startsWith('#') ? '/' + path : path;
        const response = await page.goto(origin + '/' + locale + suffix, { waitUntil: 'networkidle' });
        if (response && !response.ok()) issues.push({ label, status: response.status() });
        if (name === 'registration') await page.locator('#register[aria-pressed=true]').waitFor();
        if (name === 'dashboard') {
          await page.locator('.overview-metrics').waitFor();
          await page.locator('.pending-service').waitFor();
          assert.equal(
            await page.locator('.pending-service').getAttribute('href'),
            '/' + locale + '/bookings?view=pending#booking-' + request.id,
          );
        }
        if (name === 'pending') {
          await page.locator('.booking-card[data-state="REQUESTED"]').waitFor();
          assert.equal(await page.locator('.booking-card').count(), 1);
        }
        if (name === 'package' || name === 'shop') await page.locator('.expand-image').waitFor();
        if (name === 'rsvp') await page.locator('.rsvp-reply').waitFor();
        await page.evaluate(() => document.fonts.ready);
        if (
          screenshots &&
          (role !== 'public' || !['home', 'registration', 'directory', 'recover'].includes(name))
        ) {
          await page.screenshot({ path: join(screenshots, label + '.png'), fullPage: true });
        }
        await verify(page, label);
        if (name === 'services' && locale === 'en') {
          for (let i = 1; i <= 3; i++) {
            await page.getByRole('link', { name: 'Compare', exact: true }).first().click();
            await page.getByRole('heading', { name: 'Compare packages · ' + i + '/3' }).waitFor();
          }
          const table = page.locator('.compare table');
          assert.equal(await table.locator('thead th').count(), 4);
          assert.match(await table.innerText(), /USD/);
          await page.locator('[name=q]').fill('unknown-service');
          await page.locator('form.filters button').last().click();
          await table.waitFor();
          assert.equal(await table.locator('thead th').count(), 4);
          await page.getByRole('link', { name: 'ខ្មែរ' }).click();
          await table.waitFor();
          await page.setViewportSize({ width: 320, height: 900 });
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          await page.locator('.compare-remove').first().click();
          await page.getByRole('heading', { name: /2\/3/ }).waitFor();
          await page.locator('.compare-heading a').click();
          await page.locator('.compare table').waitFor({ state: 'detached' });
        }
      }
    }
    await page.close();
  }
} finally {
  await browser.close();
  await cleanup();
}
console.log({ checks, scans, issues: issues.length });
for (const issue of issues) console.log(JSON.stringify(issue));
assert.equal(issues.length, 0);
