import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { once } from 'node:events';
import { createInterface } from 'node:readline';

const origin = 'http://localhost:3020';
const rehearse = process.argv.includes('--rehearse');
const check = rehearse || process.argv.includes('--check');
const english = process.argv.includes('--en');
const khmer = process.argv.includes('--km');
const file = '.defense/access.json';
if (!existsSync(file)) throw Error('Run npm run demo first.');
const demo = JSON.parse(readFileSync(file, 'utf8'));
const project = '/weddings/' + demo.projects.a.id;
const windows = [
  ['a', '/bookings', 'A · Sokha & Dara'],
  ['b', '/bookings', 'B · Mala & Visal'],
  ['admin', '/admin/bookings', 'Admin · អ្នកគ្រប់គ្រង'],
  ['manager', '/reports', 'Manager · អ្នកចាត់ការ'],
  ['guest', '/rsvp#' + demo.invitation, 'Guest · ភ្ញៀវ'],
];
const chrome =
  process.env.CHROME_BIN ||
  [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].find((path) => existsSync(path));
const browser = await chromium.launch({ executablePath: chrome, headless: check });
const pages = {};
const unexpected = [];
let stage = 'startup';
async function rolePage(role) {
  const page = await browser.newPage({
    viewport: check ? { width: 1280, height: 900 } : null,
    timezoneId: 'Asia/Phnom_Penh',
  });
  page.setDefaultTimeout(10000);
  pages[role] = page;
  // Use the real login endpoint and an independent HTTP-only cookie jar for each role.
  if (role !== 'guest') {
    const login = await page.request.post(origin + '/api/auth/login', {
      headers: { origin },
      data: demo.people[role],
      maxRedirects: 0,
    });
    assert.equal(login.status(), 200, 'Sign-in failed for ' + role + ' (HTTP ' + login.status() + ').');
    const account = await login.json();
    assert.equal(account.role, ['a', 'b'].includes(role) ? 'CUSTOMER' : role.toUpperCase());
  }
  page.on('pageerror', () => unexpected.push(role + ' script error'));
  page.on('response', (res) => {
    if (res.status() >= 500) unexpected.push(role + ' HTTP ' + res.status());
  });
  if (check)
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin === origin) return route.continue();
      unexpected.push('External host: ' + url.hostname);
      return route.abort();
    });
  return page;
}
async function view(role, locale, path, ready, width) {
  stage = role + ' · ' + locale + ' · ' + path.split('#')[0];
  const p = pages[role];
  if (check) await p.setViewportSize({ width, height: 900 });
  const res = await p.goto(origin + '/' + locale + path);
  assert.equal(res.status(), 200);
  await p.locator(ready).first().waitFor();
  assert.equal(await p.locator('html').getAttribute('lang'), locale);
  await p.evaluate(() => document.fonts.ready);
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    'Horizontal overflow',
  );
  return p;
}
async function read(role, path) {
  const res = await pages[role].request.get(origin + '/api/' + path);
  assert.equal(res.status(), 200);
  return res.json();
}
const ready = {
  a: '.booking-card',
  b: '.booking-card',
  admin: '.booking-card',
  manager: '.gov-totals',
  guest: '.rsvp-options button',
};
async function inspect() {
  stage = 'two offers';
  for (const who of ['a', 'b']) {
    const offers = await read(who, 'bookings');
    assert.equal(offers.length, 1);
    const offer = offers[0];
    assert.ok(
      offer.status === 'OFFERED' &&
        !offer.slotOccupied &&
        offer.agreedUsd === '151.25' &&
        Date.parse(offer.offerExpiresAt) > Date.now() + 15 * 60000,
      'Prepare a fresh round.',
    );
  }
  const budget = await read('a', project.slice(1) + '/budget');
  assert.equal(budget.remainingUsd, '899.90');
  assert.ok(budget.overAllocated);
  const report = await read('manager', 'reports/overview');
  assert.equal(report.totals.requests, 2);
  assert.equal(report.totals.converted, 0);
  assert.ok(!('workload' in report));
  assert.equal((await pages.manager.request.get(origin + '/api/admin/audit')).status(), 403);
  assert.equal((await pages.b.request.get(origin + '/api' + project)).status(), 404);
  for (const locale of ['km', 'en']) {
    for (const [role, path] of windows) {
      const p = await view(
        role,
        locale,
        path,
        ready[role],
        role === 'manager' ? 768 : role === 'guest' || role === 'b' ? 375 : 1280,
      );
      if (role === 'a' || role === 'b') {
        await p
          .getByRole('button', {
            name: locale === 'km' ? 'យល់ព្រម និងបញ្ជាក់ការកក់' : 'Accept and confirm',
            exact: true,
          })
          .waitFor();
      }
      if (role === 'admin') assert.equal(await p.locator('.booking-card').count(), 2);
      if (role === 'guest') {
        assert.equal(await p.locator('.rsvp-reply').count(), 0);
        const program = await p.locator('.invitation-program').innerText();
        assert.match(program, /Morning ceremony/);
        assert.match(program, /Lotus Hall/);
        assert.doesNotMatch(program, /Reception/);
      }
    }
    await view('a', locale, project, '.plan-banner', 1280);
    await view('a', locale, project + '/budget', '.budget-expenses article', 375);
    await view('a', locale, project + '/guests', '.guest-row', 375);
    await view('a', locale, project + '/checklist', '.task-row', 768);
    await view('admin', locale, '/admin/audit', 'main h1', 1280);
    const catalog = await view('a', locale, '/catalog', 'img.cover', 1280);
    const photos = catalog.locator('img.cover');
    assert.equal(await photos.count(), 3);
    for (const img of await photos.all()) {
      await img.scrollIntoViewIfNeeded();
      await img.evaluate((el) => el.decode());
    }
    console.log(
      locale + ' · 11 views passed, including guest privacy, schedule, budget, tasks and all local covers.',
    );
  }
  assert.deepEqual(unexpected, []);
  console.log('Ready · រួចរាល់ · 2 open offers, 0 confirmations. No booking or RSVP submitted.');
}
async function present() {
  for (const [role, path, title] of windows) {
    const locale = english ? 'en' : khmer ? 'km' : role === 'b' || role === 'manager' ? 'en' : 'km';
    const p = await view(role, locale, path, ready[role]);
    await p.evaluate((name) => {
      document.title = name;
    }, title);
  }
  await pages.a.bringToFront();
  console.log('Choose a window by number and press Enter. Type q to close the demonstration.');
  console.log('ជ្រើសលេខ រួចចុច Enter ដើម្បីប្តូរផ្ទាំង។ វាយ q ដើម្បីបិទ។');
  windows.forEach(([, , title], i) => console.log(i + 1 + ' · ' + title));
  const input = createInterface({ input: process.stdin, output: process.stdout });
  const stop = new Promise((resolve) => {
    input.on('line', (line) => {
      if (line.trim() === 'q') return resolve();
      const item = windows[Number(line) - 1];
      if (item && !pages[item[0]].isClosed()) pages[item[0]].bringToFront().catch(() => {});
    });
    input.on('close', resolve);
    for (const p of Object.values(pages))
      p.on('close', () => {
        if (Object.values(pages).every((x) => x.isClosed())) resolve();
      });
  });
  await Promise.race([stop, once(browser, 'disconnected')]);
  input.close();
}
try {
  for (const [role] of windows) {
    stage = role + ' login';
    await rolePage(role);
  }
  if (check) {
    await inspect();
    if (rehearse) {
      const { run } = await import('./rehearse.mjs');
      await run({
        pages,
        windows,
        project,
        view,
        read,
        mark: (name) => {
          stage = name;
        },
      });
      assert.deepEqual(unexpected, []);
      console.log('Rehearsal passed. Run npm run demo -- --fresh before presenting.');
    }
  } else await present();
} catch (e) {
  // Playwright diagnostics can contain an invitation fragment. Never log a private URL.
  console.error(
    'Demo check failed at ' +
      stage +
      '. ' +
      e.message.split('\n')[0].replace(/#[^\s]+|[0-9a-f]{48,}/gi, '[private]'),
  );
  console.error('Check Docker, then use npm run demo -- --fresh if the offers were already used or expired.');
  process.exitCode = 1;
} finally {
  await Promise.allSettled(
    Object.entries(pages)
      .filter(([name]) => name !== 'guest')
      .map(([, p]) =>
        p.request.post(origin + '/api/auth/logout', { headers: { origin }, data: {}, timeout: 3000 }),
      ),
  );
  await browser.close();
}
