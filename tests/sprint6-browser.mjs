import jsQR from 'jsqr';
import sharp from 'sharp';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { catalogFixtures } from './catalog-fixtures.mjs';

const { db, session, users, cleanup } = catalogFixtures();
const origin = process.env.WEB_ORIGIN;
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
const errors = [];
async function page(width) {
  const p = await browser.newPage({ viewport: { width, height: 900 }, timezoneId: 'America/Los_Angeles' });
  p.setDefaultTimeout(8500);
  p.on('pageerror', (error) => errors.push(error.message));
  return p;
}
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const text = (scope, name) => scope.getByText(name, { exact: true });
const link = (scope, name) => scope.getByRole('link', { name });
const day = (offset) => new Date(Date.now() + 7 * 3600000 + offset * 86400000).toISOString().slice(0, 10);
async function fits(page, stage) {
  if (process.env.SPRINT6_SCREEN_DIR)
    await page.screenshot({ mask: [page.locator('.entry-pass')], path: process.env.SPRINT6_SCREEN_DIR + '/' + stage + '.png', fullPage: true });
  assert.ok(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        Array.from(document.querySelectorAll('dialog[open]')).every(
          (d) => d.scrollWidth <= d.clientWidth + 1,
        ),
    ),
    stage + ' exceeds viewport',
  );
}
try {
  const owner = await page(1320),
    visitor = await page(375);
  await owner.context().addCookies([{ name: 'wm_session', value: await session('CUSTOMER'), url: origin }]);
  const { id } = await db.wedding.create({
    data: {
      name: 'Our wedding',
      ownerId: users[0],
      partnerOne: 'Sokha',
      partnerTwo: 'Dara',
      weddingDate: new Date('2035-04-05'),
      location: 'Kampot',
      notes: 'Private project note',
      events: {
        create: [
          {
            name: 'Reception',
            starts_at: new Date('2035-04-05T12:00Z'),
            ends_at: new Date('2035-04-05T18:00Z'),
          },
          {
            name: 'Tea ceremony',
            starts_at: new Date('2035-04-05T02:00Z'),
            ends_at: new Date('2035-04-05T04:00Z'),
          },
        ],
      },
    },
  });
  const dialog = owner.getByRole('dialog');
  const field = (name) => dialog.locator('[name="' + name + '"]');
  async function save(label = 'Save changes') {
    await button(dialog, label).click();
    await dialog.waitFor({ state: 'hidden' });
  }
  async function addGuest(name, email) {
    await button(owner, 'Add guest').click();
    await field('name').fill(name);
    if (email) await field('email').fill(email);
    await save();
  }
  await owner.goto(origin + '/en');
  await button(owner, 'Add to calendar').waitFor();
  await owner.goto(origin + '/en/weddings/' + id);
  await link(owner, /Guests & RSVP/).click();
  for (const locale of ['km', 'en']) {
    await owner.goto(origin + '/' + locale + '/weddings/' + id + '/guests');
    await button(owner, locale === 'en' ? 'Design invitation' : 'រចនាធៀបការ').click();
    const editor = owner.locator('.design-editor');
    await editor.locator('select').selectOption('floral');
    await editor.locator('textarea[lang=' + locale + ']').fill(locale === 'en' ? 'Welcome!' : 'សូមស្វាគមន៍');
    await editor.locator('input[type=file]').setInputFiles('apps/web/public/wedding/bouquet.webp');
    await editor.locator('img').waitFor();
    await editor.locator('input[type=checkbox]').first().check();
    assert.match(await editor.locator('aside').innerText(), /Tea ceremony/);
    await editor.locator('button:not([type])').click();
    await editor.waitFor({ state: 'hidden' });
  }
  const navigation = owner.getByRole('navigation', { name: 'Wedding plan' });
  await navigation.locator('[aria-current="page"]').filter({ hasText: 'Guests & RSVP' }).waitFor();
  assert.equal(await navigation.getByRole('link').count(), 4);
  await addGuest('Sophea', 'sophea@example.test');
  await addGuest('វិសាល');
  const person = owner.locator('article.guest-row').filter({ hasText: 'Sophea' });
  const second = owner.locator('article.guest-row').filter({ hasText: 'វិសាល' });
  await button(second, 'Record response').click();
  await field('response').selectOption('DECLINED');
  await save();
  await button(person, 'Create invitation').click();
  await field('deadline').fill('2035-04-01T18:30');
  await button(dialog, 'Create invitation').click();
  const address = await dialog.getByLabel('Invitation link').inputValue();
  assert.ok(address.startsWith(origin + '/en/rsvp#'));
  const secret = new URL(address).hash.slice(1);
  assert.equal(secret.length, 64);
  await save('Close');
  await person.locator('.reminder summary').click();
  const reminder = await person.locator('.reminder textarea').inputValue();
  assert.ok(reminder.includes('សួស្តី') && reminder.includes('Hello') && !reminder.includes(secret));
  await person.locator('.reminder summary').click();
  await fits(owner, 'guests');
  const links = owner.getByRole('combobox', { name: 'Invitation status' });
  await links.selectOption('ACTIVE');
  assert.equal(await second.count(), 0);
  await owner.getByRole('searchbox').fill('missing');
  const print = button(owner, 'Print check-in list');
  assert.ok(await print.isDisabled());
  await button(owner, 'Clear filters').click();
  assert.equal(await owner.locator('.guest-row').count(), 2);
  await links.selectOption('INACTIVE');
  assert.equal(await person.count(), 0);
  await owner.getByRole('button', { name: /Pending/ }).click();
  assert.ok(await print.isDisabled());
  await button(owner, 'Clear filters').click();
  await owner.getByRole('searchbox').fill('sophea@example.test');
  await owner.evaluate(() => {
    window.print = () => {
      document.body.dataset.printed = 'yes';
    };
  });
  await print.click();
  assert.equal(await owner.locator('body').getAttribute('data-printed'), 'yes');
  await owner.emulateMedia({ media: 'print' });
  const sheet = await owner.locator('body').innerText();
  assert.match(sheet, /Sophea/);
  assert.doesNotMatch(sheet, /@example|វិសាល|Create invitation|Replace link|Private project/);
  assert.ok(!sheet.includes(secret));
  await fits(owner, 'print-check-in');
  await owner.emulateMedia({ media: 'screen' });
  await button(owner, 'Clear filters').click();
  const urls = [];
  visitor.on('request', (req) => urls.push(req.url()));
  await visitor.goto(address);
  await button(visitor, 'I’ll attend').waitFor();
  await text(visitor, 'Welcome!').waitFor();
  const map = link(visitor, 'Directions');
  assert.equal(await map.getAttribute('href'), 'https://www.google.com/maps/search/?api=1&query=Kampot');
  assert.equal(await map.getAttribute('referrerpolicy'), 'no-referrer');
  assert.match(await visitor.locator('.rsvp-date').innerText(), /days/);
  assert.match(await visitor.locator('.invitation-program').innerText(), /Tea ceremony/);
  assert.doesNotMatch(await visitor.locator('main').innerText(), /Reception/);
  await visitor.locator('.invitation-cover').evaluate((img) => img.decode());
  const download = visitor.waitForEvent('download');
  await button(visitor, 'Add to calendar').click();
  const calendar = await readFile(await (await download).path(), 'utf8');
  assert.ok(calendar.includes('DTSTART;VALUE=DATE:20350405\r\n'));
  assert.ok(calendar.includes('SUMMARY:Sokha & Dara\r\nLOCATION:Kampot\r\n'));
  assert.ok(!calendar.includes(secret) && !/Sophea|Private project|@example/.test(calendar));
  assert.doesNotMatch(await visitor.locator('body').innerText(), /Private project|វិសាល|@example|Sign in/);
  await fits(visitor, 'rsvp');
  await link(visitor, 'ខ្មែរ').click();
  await text(visitor, 'សូមស្វាគមន៍').waitFor();
  assert.equal(await link(visitor, 'មើលផ្លូវ').getAttribute('rel'), 'noopener noreferrer');
  await button(visitor, 'ខ្ញុំនឹងចូលរួម').click();
  await visitor.getByRole('status').waitFor();
  assert.equal(await button(visitor, 'ខ្ញុំនឹងចូលរួម').getAttribute('aria-pressed'), 'true');
  assert.ok(urls.every((url) => !url.includes(secret)));
  await visitor.route('**/api/rsvp/pass', (route) => route.fulfill({ status: 503 }), { times: 1 });
  await button(visitor, 'ទទួលប័ណ្ណចូល').click();
  await visitor.locator('.entry-pass [role=alert]').waitFor();
  assert.equal(await button(visitor, 'ខ្ញុំនឹងចូលរួម').getAttribute('aria-pressed'), 'true');
  await button(visitor, 'ទទួលប័ណ្ណចូល').click();
  const png = visitor.waitForEvent('download');
  await button(visitor, 'ទាញយកប័ណ្ណ').click();
  const { data, info } = await sharp(await (await png).path()).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const pass = jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data;
  assert.ok(/^[0-9a-f]{48}$/.test(pass) && !pass.includes(secret));
  await fits(visitor, 'rsvp-km');
  await owner.reload();
  await text(person, 'Attending').waitFor();
  await owner.locator('.seating summary').click();
  await owner.locator('.seating input[name=name]').fill('Family');
  await owner.locator('.seating input[name=capacity]').fill('1');
  await button(owner, 'Add table').click();
  await owner.getByLabel('Seat a guest · Family').selectOption({ label: 'Sophea' });
  await owner.locator('.seat-person').waitFor();
  await fits(owner, 'seating');
  await owner.reload();
  await text(person, 'Table · Family').waitFor();
  await owner.locator('.inbox-link').click();
  await link(dialog, /Guest attending/).waitFor();
  await button(dialog, 'Mark as read').click();
  await dialog.locator('.unread').waitFor({ state: 'hidden' });
  await save('Close');
  await button(person, 'Revoke link').click();
  await save('Revoke link');
  await visitor.reload();
  await visitor.locator('main').getByRole('alert').waitFor();
  assert.equal(await visitor.getByRole('button').and(visitor.locator(':not([data-next-mark])')).count(), 0);
  await owner.setViewportSize({ width: 375, height: 850 });
  await link(owner, 'ខ្មែរ').click();
  await text(person, 'បានដកហូតតំណ').waitFor();
  await owner.locator('.seating summary').click();
  await owner.locator('.seat-person').waitFor();
  await owner.locator('.arrivals summary').click();
  await owner.locator('.arrivals input').fill('Sophea');
  owner.once('dialog', (dialog) => dialog.accept());
  await button(owner, 'បញ្ជាក់ការមកដល់').click();
  await owner.locator('.arrivals [role=status]').waitFor();
  assert.match(await owner.locator('.arrivals [role=status]').innerText(), /Sophea · Family/);
  await fits(owner, 'guests-km');
  await owner.locator('.guest-tools select').selectOption('REVOKED');
  assert.equal(await second.count(), 0);
  await owner.emulateMedia({ media: 'print' });
  assert.match(await owner.locator('body').innerText(), /Sophea/);
  await owner.emulateMedia({ media: 'screen' });
  await link(owner, 'English').click();
  await navigation.getByRole('link', { name: 'Checklist & timeline' }).click();
  await navigation.locator('[aria-current="page"]').filter({ hasText: 'Checklist & timeline' }).waitFor();
  async function addTask(title, due, priority, lead) {
    await button(owner, 'Add task').click();
    await field('title').fill(title);
    await field('dueOn').fill(due);
    await field('priority').selectOption(priority);
    await field('remindDays').selectOption(lead);
    await save();
  }
  await addTask('Confirm flowers', day(1), 'HIGH', '3');
  await addTask('Collect outfits', day(-1), 'LOW', 'off');
  await owner.locator('.inbox-link').click();
  await link(dialog, /Task coming up/).waitFor();
  await button(dialog, 'Mark all as read').click();
  await dialog.locator('.unread').waitFor({ state: 'hidden' });
  await save('Close');
  await button(owner, 'Mark complete · Collect outfits').click();
  await text(owner, '50%').waitFor();
  await fits(owner, 'checklist');
  await button(owner, 'Reopen · Collect outfits').click();
  await text(owner, '0%').waitFor();
  await button(owner, 'Timeline').click();
  assert.deepEqual(await owner.locator('.coord-event h3').allTextContents(), ['Tea ceremony', 'Reception']);
  assert.match(await owner.locator('.coord-event').last().innerText(), /19:00.*6 April 2035.*01:00/);
  await link(owner, 'ខ្មែរ').click();
  await button(owner, 'កាលវិភាគ').click();
  await fits(owner, 'timeline-km');
  const flowers = owner.locator('.task-row').filter({ hasText: 'Confirm flowers' });
  await button(flowers, 'កែប្រែ').click();
  await field('title').fill('រៀបចំផ្កា');
  await save('រក្សាទុកការផ្លាស់ប្តូរ');
  const edited = owner.locator('.task-row').filter({ hasText: 'រៀបចំផ្កា' });
  await button(edited, 'លុប').click();
  await save('លុប');
  await edited.waitFor({ state: 'hidden' });
  await link(owner, 'English').click();
  await owner.locator('.shared-plans summary').click();
  await button(owner, 'Create invitation code').click();
  const code = await dialog.getByLabel('Invitation code').inputValue();
  await button(dialog, 'Close').click();
  const partner = await page(375);
  await partner.context().addCookies([{ name: 'wm_session', value: await session('CUSTOMER'), url: origin }]);
  await partner.goto(origin + '/en');
  await partner.locator('.shared-plans summary').click();
  await partner.getByLabel('Invitation code').fill(code);
  await button(partner, 'Join').click();
  await partner.locator('.shared-note').waitFor();
  assert.equal(await button(partner, 'Add task').count(), 0);
  assert.equal(await partner.locator('.wedding-nav').count(), 0);
  await owner.reload();
  await owner.locator('.shared-plans summary').click();
  await owner.locator('[name=permission]').selectOption('EDIT');
  await button(owner, 'Save changes').click();
  await owner.locator('.shared-plans summary').filter({ hasText: 'Edit tasks' }).waitFor();
  await partner.reload();
  await button(partner, 'Add task').click();
  await partner.locator('[name=title]').fill('Bring the rings');
  await partner.locator('[name=assignedTo]').selectOption('PARTNER');
  await button(partner, 'Save changes').click();
  await text(partner, 'Bring the rings').waitFor();
  await fits(partner, 'partner');
  await link(partner, 'ខ្មែរ').click();
  await text(partner, 'Bring the rings').waitFor();
  await fits(partner, 'partner-km');
  await owner.reload();
  await text(owner, 'Bring the rings').waitFor();
  await owner.locator('.shared-plans summary').click();
  await fits(owner, 'sharing');
  await button(owner, 'Revoke access').click();
  await button(owner, 'Create invitation code').waitFor();
  await partner.reload();
  await partner.locator('main [role=alert]').waitFor();
  assert.equal(await partner.locator('.task-row').count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    'Sprint 6 browser passed: guest list, anonymous bilingual RSVP, revocation, inbox, checklist, reminders and timeline.',
  );
} finally {
  await browser.close();
  await cleanup();
}
