import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { catalogFixtures } from './catalog-fixtures.mjs';

const { db, users, shops, categories, marker, session, cleanup } = catalogFixtures();
const base = process.env.TEST_API_URL || 'http://127.0.0.1:4000/api/';
const origin = process.env.WEB_ORIGIN;
let admin, customer, manager;
before(async () => {
  assert.ok(origin && process.env.DATABASE_URL);
  admin = await session('ADMIN');
  customer = await session('CUSTOMER');
  manager = await session('MANAGER');
});
after(cleanup);
async function call(path, { token, method = 'GET', data, status = 200 } = {}) {
  const headers = { origin };
  if (token) headers.cookie = 'wm_session=' + token;
  const multipart = data instanceof FormData;
  if (data && !multipart) headers['Content-Type'] = 'application/json';
  const response = await fetch(new URL(path, base), {
    headers,
    method,
    body: multipart ? data : JSON.stringify(data),
  });
  if (response.status !== status)
    assert.fail(
      method +
        ' ' +
        path +
        ' expected ' +
        status +
        ' got ' +
        response.status +
        ' ' +
        (await response.text()).slice(0, 360),
    );
  return response;
}
const get = async (path, status = 200) => (await call('catalog/' + path, { status })).json();
async function save(type, data, id, status = id ? 200 : 201) {
  const res = await call('admin/catalog/' + type + (id ? '/' + id : ''), {
    method: id ? 'PUT' : 'POST',
    token: admin,
    data,
    status,
  });
  const row = await res.json();
  if (!id && res.ok && type === 'shops') shops.push(row.id);
  if (!id && res.ok && type === 'categories') categories.push(row.id);
  return row;
}
const deactivate = (type, id) => call('admin/catalog/' + type + '/' + id, { token: admin, method: 'DELETE' });
const title = {
  name_en: 'Garden ' + marker,
  name_km: 'សួន' + marker,
  description_en: 'Reception venue',
  description_km: 'ទីតាំងពិធី',
};
const draft = {
  ...title,
  active: true,
  published: false,
  phone: '012 345 678',
  location: 'Kampot',
  location_km: 'កំពត',
  categoryIds: [],
};

test('staff guards, unknown fields, duplicate category and transactional rollback', async () => {
  for (const [token, status] of [
    [undefined, 401],
    [customer, 403],
    [manager, 403],
  ]) {
    for (const method of ['GET', 'POST', 'PUT', 'DELETE']) {
      const suffix = method === 'GET' ? '' : method === 'POST' ? '/shops' : '/shops/' + randomUUID();
      await call('admin/catalog' + suffix, { token, status, method });
    }
  }
  const category = { name_en: 'Music ' + marker, name_km: 'តន្ត្រី' + marker, active: true };
  await save('categories', category);
  await save('categories', category, undefined, 409);
  await save('shops', { ...draft, role: 'ADMIN' }, undefined, 400);
  await save('shops', { ...draft, categoryIds: [randomUUID()] }, undefined, 400);
  assert.equal(await db.shop_translations.count({ where: { name: title.name_en } }), 0);
  const row = await save('shops', draft);
  await save('shops', { ...draft, name_en: 'partial', description_km: ' ' }, row.id, 400);
  assert.equal(
    (await db.shop_translations.findFirstOrThrow({ where: { shop_id: row.id, locale: 'en' } })).name,
    title.name_en,
  );
  await get('shops/' + row.id, 404);
  const spec = await (await call('openapi.json')).json();
  assert.ok(spec.paths['/catalog/packages']);
});

test('bilingual filters, eligible resources, deactivation and historical references', async () => {
  const category = await save('categories', {
    name_en: 'Gardens ' + marker,
    name_km: 'សួនផ្កា' + marker,
    active: true,
  });
  const shopData = { ...draft, published: true, categoryIds: [category.id] };
  const shop = await save('shops', shopData);
  const other = await save('shops', draft);
  const resource = await save('resources', { name: 'Room A', active: true, shop_id: shop.id });
  const foreign = await save('resources', { name: 'Room B', active: true, shop_id: other.id });
  const data = {
    ...title,
    shop_id: shop.id,
    active: true,
    published: true,
    advertised_usd: '123.45',
    name_en: 'Sunrise ' + marker,
    name_km: 'ព្រះអាទិត្យ' + marker,
    inclusions_en: 'Dinner',
    inclusions_km: 'អាហារពេលល្ងាច',
    resourceIds: [resource.id],
  };
  for (const extra of [
    { resourceIds: [foreign.id] },
    { resourceIds: [] },
    { advertised_usd: '123.456' },
    { advertised_usd: -1 },
  ]) {
    await save('packages', { ...data, ...extra }, undefined, 400);
  }
  const pkg = await save('packages', data);
  await save('packages', {
    ...data,
    name_en: 'Evening ' + marker,
    name_km: 'ល្ងាច' + marker,
    advertised_usd: '40',
  });
  const q = '?category=' + category.id;
  for (const listing of ['shops', 'packages']) {
    for (const keyword of [data.name_km, data.name_en.toUpperCase(), title.name_km, title.name_en]) {
      const page = await get(
        listing +
          q +
          '&' +
          new URLSearchParams({ q: keyword, min: '123.45', max: '123.45', location: 'កំពត' }),
      );
      assert.equal(page.total, 1);
      assert.equal(page.items[0].id, listing === 'shops' ? shop.id : pkg.id);
    }
    for (const suffix of [
      '&location=Siem',
      '&q=' + encodeURIComponent(data.name_en) + '&max=99',
      '&q=%25',
      '&min=200',
    ]) {
      assert.equal((await get(listing + q + suffix)).total, 0);
    }
    for (const invalid of ['min=5&max=2', 'max=-1', 'page=0', 'size=90', 'q=a&q=b', 'category=fish'])
      await get(listing + '?' + invalid, 400);
  }
  const first = await get('packages' + q + '&size=1');
  assert.equal(first.total, 2);
  assert.equal((await get('packages' + q + '&size=1&page=2')).items[0].id, pkg.id);
  assert.equal(
    (await get('shops' + q + '&q=' + encodeURIComponent(data.name_en))).items[0].packages[0].advertised_usd,
    '123.45',
  );
  const detail = await get('packages/' + pkg.id);
  assert.equal(detail.package_translations.length, 2);
  assert.ok(!('package_resources' in detail));
  await save('packages', { ...data, published: false }, pkg.id);
  await get('packages/' + pkg.id, 404);
  assert.equal((await get('shops' + q + '&q=' + encodeURIComponent(data.name_en))).total, 0);
  await save('packages', data, pkg.id);
  const wedding = await db.wedding.create({ data: { ownerId: users[1], name: 'Integration' } });
  const event = await db.events.create({
    data: {
      wedding_id: wedding.id,
      name: 'Reception',
      starts_at: new Date('2031-01-01'),
      ends_at: new Date('2031-01-02'),
    },
  });
  const booking = await db.bookings.create({
    data: {
      event_id: event.id,
      package_id: pkg.id,
      resource_id: resource.id,
      starts_at: event.starts_at,
      ends_at: event.ends_at,
    },
  });
  await deactivate('resources', resource.id);
  await get('packages/' + pkg.id, 404);
  await save('resources', { name: 'Renamed', active: true, shop_id: shop.id }, resource.id);
  await get('packages/' + pkg.id);
  await deactivate('categories', category.id);
  await get('shops/' + shop.id, 404);
  await get('packages/' + pkg.id, 404);
  await save(
    'categories',
    { name_en: category.name_en, name_km: category.name_km, active: true },
    category.id,
  );
  await deactivate('packages', pkg.id);
  await get('packages/' + pkg.id, 404);
  await deactivate('shops', shop.id);
  await get('shops/' + shop.id, 404);
  assert.equal((await db.bookings.findUniqueOrThrow({ where: { id: booking.id } })).resource_id, resource.id);
  assert.ok(
    await db.audit_logs.count({
      where: { actor_id: users[0], entity_id: shop.id, action: 'catalog.shops.deactivate' },
    }),
  );
});

test('uploaded images and video links respect shop visibility', async () => {
  const cat = await save('categories', {
    active: true,
    name_en: 'Media ' + marker,
    name_km: 'រូបភាព' + marker,
  });
  const shop = await save('shops', { ...draft, categoryIds: [cat.id], published: true });
  const media = {
    shop_id: shop.id,
    kind: 'PHOTO',
    active: true,
    caption_en: 'Bouquet',
    caption_km: 'បាច់ផ្កា',
  };
  function upload(bytes) {
    const form = new FormData();
    form.append('metadata', JSON.stringify(media));
    form.append('photo', new Blob([bytes], { type: 'image/png' }), 'sample.png');
    return form;
  }
  await save('media', upload('not a real PNG'), undefined, 400);
  await save('media', { ...media, kind: 'VIDEO', url: 'javascript:alert(1)' }, undefined, 400);
  await save('media', { ...media, kind: 'VIDEO', url: 'https://youtu.be/abcdefghijk?si=share' });
  const png = await sharp({ create: { width: 16, height: 16, channels: 3, background: '#256344' } })
    .png()
    .toBuffer();
  const image = await save('media', upload(png));
  assert.equal(image.photo, undefined);
  const path = 'catalog/photos/' + image.id;
  const response = await call(path);
  assert.equal(response.headers.get('content-type'), 'image/webp');
  assert.equal((await sharp(Buffer.from(await response.arrayBuffer())).metadata()).format, 'webp');
  await save('media', { ...media, caption_en: 'Flowers' }, image.id);
  const portfolio = (await get('shops/' + shop.id)).shop_media;
  assert.equal(portfolio.length, 2);
  assert.equal(portfolio.find((m) => m.kind === 'VIDEO').url, 'https://www.youtube.com/watch?v=abcdefghijk');
  await deactivate('media', image.id);
  await call(path, { status: 404 });
  await call('admin/' + path, { token: admin });
  await call('admin/' + path, { token: customer, status: 403 });
  await save('media', media, image.id);
  await deactivate('shops', shop.id);
  await call(path, { status: 404 });
});
