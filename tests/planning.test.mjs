import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { catalogFixtures } from './catalog-fixtures.mjs';

const { db, session, users, shops, cleanup } = catalogFixtures();
const base = process.env.TEST_API_URL || 'http://127.0.0.1:4000/api/';
let owner, other, admin, manager;
before(async () => {
  assert.ok(process.env.WEB_ORIGIN && process.env.DATABASE_URL);
  owner = await session('CUSTOMER');
  other = await session('CUSTOMER');
  admin = await session('ADMIN');
  manager = await session('MANAGER');
});
after(cleanup);
async function request(method, path, body, expected = 200, token = owner, revision) {
  const headers = { origin: process.env.WEB_ORIGIN, 'content-type': 'application/json' };
  if (token) headers.cookie = 'wm_session=' + token;
  if (revision !== undefined) headers['If-Match'] = '"' + revision + '"';
  const res = await fetch(new URL('weddings' + path, base), { method, headers, body: JSON.stringify(body) });
  const result = res.status === 204 ? undefined : await res.json();
  assert.equal(res.status, expected, method + ' ' + path + ' ' + JSON.stringify(result));
  return result;
}
const create = (name) => request('POST', '', { name }, 201);
const ceremony = {
  name: 'ពិធីភ្ជាប់ពាក្យ',
  kind: 'CEREMONY',
  startsAt: '2032-02-29T08:30+07:00',
  endsAt: '2032-02-29T10:00+07:00',
  location: 'ភ្នំពេញ',
  description: 'Family gathering',
};

test('existing projects, optional details, date-only validation and ordered multi-day schedule', async () => {
  const legacy = await db.wedding.create({ data: { ownerId: users[0], name: 'Original wedding' } });
  const path = '/' + legacy.id;
  const initial = await request('GET', path);
  assert.equal(initial.status, 'PLANNING');
  assert.equal(initial.weddingDate, null);
  assert.deepEqual(initial.events, []);
  for (const data of [
    { weddingDate: '2031-02-29' },
    { weddingDate: '2030-13-12' },
    { weddingDate: '2030-10-31T00:00Z' },
    { name: '  ' },
    { ownerId: users[1] },
    { status: 'ARCHIVED' },
    { partnerOne: 'x'.repeat(121) },
    {},
  ]) {
    await request('PATCH', path, data, 400);
  }
  const changed = await request(
    'PATCH',
    path,
    {
      partnerOne: ' សុខា ',
      partnerTwo: 'Dara',
      name: 'Our day',
      weddingDate: '2032-02-29',
      notes: 'Family',
      location: 'Kampot',
    },
    200,
    owner,
    0,
  );
  assert.equal(changed.weddingDate, '2032-02-29');
  assert.equal(changed.partnerOne, 'សុខា');
  assert.equal(changed.revision, 1);
  const overnight = await request(
    'POST',
    path + '/events',
    {
      ...ceremony,
      name: 'Reception',
      kind: 'RECEPTION',
      startsAt: '2032-02-29T23:30+07:00',
      endsAt: '2032-03-01T01:00+07:00',
    },
    201,
  );
  const first = await request('POST', path + '/events', ceremony, 201);
  const list = await request('GET', path + '/events');
  assert.deepEqual(
    list.map((e) => e.id),
    [first.id, overnight.id],
  );
  assert.equal(first.startsAt, '2032-02-29T01:30:00.000Z');
  assert.equal(overnight.endsAt, '2032-02-29T18:00:00.000Z');
  assert.equal((await request('GET', '')).find((w) => w.id === legacy.id).eventCount, 2);
  await request('PATCH', path, { weddingDate: '2032-03-01', notes: null });
  const project = await request('GET', path);
  assert.equal(project.notes, null);
  assert.equal(project.partnerTwo, 'Dara');
  assert.equal(project.events[0].startsAt, first.startsAt);
  const eventPath = path + '/events/' + first.id;
  for (const data of [
    { endsAt: ceremony.startsAt },
    { startsAt: '2032-02-30T12:00+07:00' },
    { startsAt: '2032-02-29T08:00' },
    { kind: 'GUEST' },
    { weddingId: legacy.id },
    { name: ' ' },
  ]) {
    await request('PATCH', eventPath, data, 400);
  }
  const edit = await request('PATCH', eventPath, { name: 'Tea ceremony', endsAt: '2032-02-29T09:30+07:00' });
  assert.equal(edit.name, 'Tea ceremony');
  assert.equal(edit.description, ceremony.description);
  await request('DELETE', eventPath, undefined, 204);
  await request('GET', eventPath, undefined, 404);
  assert.equal((await request('GET', path + '/events')).length, 1);
});

test('every planning operation is customer-only and scopes events to their parent and owner', async () => {
  const first = await create('One');
  const second = await create('Two');
  const root = '/' + first.id;
  const event = await request('POST', root + '/events', ceremony, 201);
  const suffix = '/events/' + event.id;
  for (const [method, part, body] of [
    ['GET', ''],
    ['PATCH', '', { name: 'Other' }],
    ['PATCH', '/status', { status: 'ARCHIVED' }],
    ['GET', '/events'],
    ['POST', '/events', ceremony],
    ['GET', suffix],
    ['PATCH', suffix, { name: 'Other' }],
    ['DELETE', suffix],
  ]) {
    for (const [token, status] of [
      [null, 401],
      [other, 404],
      [admin, 403],
      [manager, 403],
    ]) {
      await request(method, root + part, body, status, token);
    }
    if (part === suffix) await request(method, '/' + second.id + part, body, 404);
  }
  assert.equal((await request('GET', root)).events[0].name, ceremony.name);
  await request('POST', '', { name: 'Spoof', ownerId: users[1] }, 400);
});

test('read-only lifecycle and optimistic concurrency protect edits, including event creation', async () => {
  const project = await create('Archive');
  const root = '/' + project.id;
  const event = await request('POST', root + '/events', ceremony, 201, owner, 0);
  const stale = await request('POST', root + '/events', ceremony, 409, owner, 0);
  assert.equal(stale.message, 'STALE_PROJECT');
  await request('PATCH', root + '/status', { status: 'COMPLETED' });
  await request('PATCH', root, { partnerTwo: 'test' }, 409);
  await request('POST', root + '/events', ceremony, 409);
  await request('PATCH', root + '/status', { status: 'ARCHIVED' });
  await request('PATCH', root + '/events/' + event.id, { name: 'Edit' }, 409);
  await request('DELETE', root + '/events/' + event.id, undefined, 409);
  const restored = await request('PATCH', root + '/status', { status: 'PLANNING' });
  assert.equal(restored.revision, 4);
  const concurrent = await Promise.all(
    ['Morning', 'Afternoon'].map((name) =>
      fetch(new URL('weddings' + root, base), {
        method: 'PATCH',
        headers: {
          origin: process.env.WEB_ORIGIN,
          cookie: 'wm_session=' + owner,
          'content-type': 'application/json',
          'If-Match': '"4"',
        },
        body: JSON.stringify({ name }),
      }),
    ),
  );
  assert.deepEqual(concurrent.map((res) => res.status).sort(), [200, 409]);
  assert.equal((await request('GET', root)).revision, 5);
});

test('linked bookings protect dates, event details, archival and history', async () => {
  const project = await create('Booked');
  const root = '/' + project.id;
  const event = await request('POST', root + '/events', ceremony, 201);
  const path = root + '/events/' + event.id;
  const shop = await db.shops.create({ data: {} });
  shops.push(shop.id);
  const pkg = await db.packages.create({ data: { shop_id: shop.id, advertised_usd: 250 } });
  const booking = await db.bookings.create({
    data: { event_id: event.id, package_id: pkg.id, starts_at: event.startsAt, ends_at: event.endsAt },
  });
  for (const data of [{ weddingDate: '2033-02-01' }, { location: 'Siem Reap' }])
    await request('PATCH', root, data, 409);
  await request('PATCH', root + '/status', { status: 'ARCHIVED' }, 409);
  for (const data of [
    { startsAt: '2032-02-29T09:30+07:00' },
    { location: 'New hall' },
    { kind: 'RECEPTION' },
  ])
    await request('PATCH', path, data, 409);
  const safe = await request('PATCH', path, { description: 'Updated note' });
  assert.equal(safe.scheduleLocked, true);
  await request('DELETE', path, undefined, 409);
  await db.bookings.update({ where: { id: booking.id }, data: { status: 'CANCELLED' } });
  const released = await request('PATCH', path, { location: 'New hall' });
  assert.equal(released.scheduleLocked, false);
  assert.equal(released.hasBookings, true);
  await request('DELETE', path, undefined, 409);
  assert.equal((await db.bookings.findUniqueOrThrow({ where: { id: booking.id } })).event_id, event.id);
});

test('PostgreSQL rejects invalid profile data and empty or reversed event intervals', async () => {
  const project = await create('Constraints');
  await assert.rejects(
    db.$executeRaw`UPDATE weddings SET partner_one='  ' WHERE id=${project.id}::uuid`,
    (e) => e.meta?.code === '23514',
  );
  for (const end of ['2032-05-01T09:00Z', '2032-05-01T08:59Z']) {
    await assert.rejects(
      db.$executeRaw`INSERT INTO events(wedding_id,name,starts_at,ends_at)
      VALUES (${project.id}::uuid, 'Invalid', '2032-05-01T09:00Z', ${end}::timestamptz)`,
      (e) => e.meta?.code === '23514',
    );
  }
});
