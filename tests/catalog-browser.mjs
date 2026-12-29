import { chromium } from 'playwright';
import { catalogFixtures } from './catalog-fixtures.mjs';
import assert from 'node:assert/strict';
import sharp from 'sharp';

const origin = process.env.WEB_ORIGIN;
const { marker, session, shops, categories, cleanup } = catalogFixtures();
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
const admin = await browser.newPage({ viewport: { width: 1150, height: 920 } });
const publicPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
const shop = 'Orchid ' + marker,
  category = 'Flowers ' + marker,
  service = 'Bridal flowers ' + marker;
const errors = [];
for (const page of [admin, publicPage]) {
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => errors.push(e.message));
}
const button = (name) => admin.getByRole('button', { name, exact: true });
const field = (name) => admin.locator('[name="' + name + '"]');
async function fill(data) {
  for (const [key, value] of Object.entries(data)) await field(key).fill(value);
}
async function add(section) {
  await button(section).click();
  await button('Add new').click();
}
async function save(section, editing = false) {
  const result = admin.waitForResponse(
    (r) =>
      r.url().includes('/api/admin/catalog/' + section) &&
      r.request().method() === (editing ? 'PUT' : 'POST'),
  );
  await button('Save changes').click();
  const res = await result;
  assert.ok(res.ok(), await res.text());
  const { id } = await res.json();
  if (!editing && section === 'shops') shops.push(id);
  if (!editing && section === 'categories') categories.push(id);
  await admin.getByText('Changes saved.', { exact: true }).waitFor();
  return id;
}
async function fits(page) {
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    'Horizontal overflow on ' + page.url(),
  );
}
try {
  await admin.context().addCookies([{ name: 'wm_session', value: await session('ADMIN'), url: origin }]);
  await admin.goto(origin + '/en');
  await admin.getByRole('link', { name: 'Manage catalog' }).click();
  await add('Categories');
  await fill({ name_en: category, name_km: 'ផ្កា ' + marker });
  const categoryId = await save('categories');
  await add('Shops');
  await fill({
    name_en: shop,
    name_km: 'អ័រគីដេ ' + marker,
    description_en: 'Handmade flowers',
    description_km: 'ផ្កាធ្វើដោយដៃ',
    location: 'Kampot',
    location_km: 'កំពត',
    phone: '010 555 555',
  });
  await admin.getByLabel(category, { exact: true }).check();
  await field('published').check();
  const shopId = await save('shops');
  await add('Resources');
  await field('shop_id').selectOption(shopId);
  await fill({ name: 'Floral team ' + marker });
  await save('resources');
  await add('Packages');
  await field('shop_id').selectOption(shopId);
  await fill({
    name_en: service,
    name_km: 'ផ្កាកូនក្រមុំ ' + marker,
    description_en: 'Fresh seasonal flowers',
    description_km: 'ផ្កាស្រស់តាមរដូវ',
    inclusions_en: 'Delivery and bouquet',
    inclusions_km: 'ការដឹកជញ្ជូន និងបាច់ផ្កា',
    advertised_usd: '199.50',
  });
  await field('resourceIds').check();
  await field('published').check();
  const packageId = await save('packages');
  await add('Media');
  await field('shop_id').selectOption(shopId);
  await fill({ caption_en: 'Orchid petals', caption_km: 'ផ្កាអ័រគីដេ' });
  const buffer = await sharp({ create: { width: 32, height: 32, channels: 3, background: '#78885c' } })
    .png()
    .toBuffer();
  await field('photo').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer });
  await save('media');
  await publicPage.goto(origin + '/en');
  const finder = publicPage.getByRole('search');
  await finder.locator('[name="q"]').fill(service);
  await finder.locator('[name="location"]').fill('កំពត');
  await finder.locator('[name="max"]').fill('199.50');
  await finder.getByRole('button', { name: 'Find services' }).click();
  await publicPage.getByText('1 result', { exact: true }).waitFor();
  await publicPage.getByRole('link', { name: service }).waitFor();
  assert.equal(new URL(publicPage.url()).searchParams.get('max'), '199.50');
  await publicPage.goto(origin + '/en/catalog');
  await fits(publicPage);
  await publicPage.getByRole('link', { name: 'Service packages', exact: true }).click();
  await publicPage.locator('[name="q"]').fill(service);
  await publicPage.getByRole('button', { name: 'Filters', exact: true }).click();
  await publicPage.locator('[name="category"]').selectOption(categoryId);
  await publicPage.locator('[name="location"]').fill('កំពត');
  await publicPage.locator('[name="max"]').fill('200');
  await publicPage.getByRole('button', { name: 'Apply filters', exact: true }).click();
  await publicPage.getByText('1 result', { exact: true }).waitFor();
  await publicPage.getByRole('link', { name: 'ខ្មែរ' }).click();
  const booking = publicPage.getByRole('link', { name: 'ស្នើសុំកក់សេវា', exact: true });
  assert.equal(await booking.getAttribute('href'), '/km/bookings?package=' + packageId);
  await publicPage.getByText('ផ្កាកូនក្រមុំ ' + marker, { exact: true }).click();
  await publicPage.getByText('ការដឹកជញ្ជូន និងបាច់ផ្កា', { exact: true }).waitFor();
  await fits(publicPage);
  await publicPage.getByRole('link', { name: 'English' }).click();
  await publicPage.getByText('Delivery and bouquet').waitFor();
  await publicPage.getByRole('link', { name: shop }).click();
  await publicPage.getByText('Handmade flowers').waitFor();
  const image = publicPage.getByRole('img', { name: 'Orchid petals' });
  await image.evaluate((img) => img.decode());
  await publicPage.getByRole('link', { name: 'Request booking', exact: true }).click();
  await publicPage.getByRole('heading', { name: 'Sign in to continue with this booking.' }).waitFor();
  assert.equal(publicPage.url(), origin + '/en/bookings?package=' + packageId);
  await publicPage.goBack();
  await publicPage.getByRole('link', { name: 'Wedding directory' }).click();
  assert.equal(new URL(publicPage.url()).searchParams.get('q'), service);
  await publicPage.getByRole('link', { name: 'Clear filters' }).click();
  await publicPage.locator('[name="q"]').fill('unknown-' + marker);
  await publicPage.getByRole('button', { name: 'Search', exact: true }).click();
  await publicPage.getByText('No matches.', { exact: false }).waitFor();
  await admin.setViewportSize({ width: 375, height: 812 });
  await button('Packages').click();
  await admin
    .locator('.admin-row')
    .filter({ hasText: service })
    .getByRole('button', { name: 'Edit' })
    .click();
  await fits(admin);
  await field('published').uncheck();
  await save('packages', true);
  assert.equal((await publicPage.request.get(origin + '/api/catalog/packages/' + packageId)).status(), 404);
  await publicPage.goto(origin + '/km/catalog/packages/' + packageId);
  await publicPage.getByRole('heading', { name: 'មិនមានព័ត៌មាននេះទេ' }).waitFor();
  await publicPage.goto(origin + '/km/admin/catalog');
  await publicPage.getByRole('main').getByRole('alert').waitFor();
  await admin.goto(origin + '/km/admin/catalog');
  await admin.getByRole('button', { name: 'ហាង', exact: true }).click();
  await admin.getByText('អ័រគីដេ ' + marker, { exact: true }).waitFor();
  await fits(admin);
  assert.deepEqual(errors, []);
  console.log(
    'Passed admin create/edit, media upload, catalog filters, bilingual navigation and mobile layouts.',
  );
} finally {
  await browser.close();
  await cleanup();
}
