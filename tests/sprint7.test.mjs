import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { sprint5Fixtures } from './sprint5-fixtures.mjs';
import { hash, localOnly, mail } from './recovery-fixture.mjs';

const { db, users, setup, call, cleanup, wedding, marker, shops, categories } = sprint5Fixtures();
let account, customer, admin, manager, other;
const email = randomUUID() + '@example.test',
  password = 'original-password-5678';
const reset = (token, pw = 'changed-password-6789', status = 204) =>
  call(null, 'auth/reset-password', 'POST', { token, password: pw }, status);
const forgot = (address = email) =>
  call(null, 'auth/forgot-password', 'POST', { email: address, locale: 'km' }, 202);
before(async () => {
  localOnly();
  ({ admin, manager, customer, other } = await setup());
  account = await call(null, 'auth/register', 'POST', { email, password }, 201);
  users.push(account.id);
});
after(cleanup);

test('profiles retain Khmer text and language without accepting permission or identity changes', async () => {
  for (const bad of [{ role: 'ADMIN' }, { email }, { preferredLocale: 'fr' }, { displayName: ' ' }, {}])
    await call(customer, 'auth/me', 'PATCH', bad, 400);
  const spec = await call(null, 'openapi.json');
  for (const path of [
    '/reports/overview',
    '/admin/audit',
    '/admin/customers/{id}',
    '/auth/reset-password',
    '/auth/forgot-password',
  ])
    assert.ok(spec.paths[path]);
  const data = await call(customer, 'auth/me', 'PATCH', { displayName: ' សុភា ', preferredLocale: 'en' });
  assert.equal(data.displayName, 'សុភា');
  assert.deepEqual(await call(customer, 'auth/me'), data);
  assert.equal(data.preferredLocale, 'en');
  assert.equal((await call(other, 'auth/me')).displayName, null);
  assert.ok(!('passwordHash' in data));
  const w = await wedding(11);
  await call(
    customer,
    'weddings/' + w.id + '/tasks',
    'POST',
    { title: 'Order flowers', completed: true },
    201,
  );
  const own = (await call(customer, 'weddings')).find((i) => i.id === w.id);
  assert.equal(own.completedTasks, 1);
  assert.equal(own.taskCount, 1);
  assert.deepEqual(await call(other, 'weddings'), []);
});

test('recovery hides membership, replaces secrets, checks expiry and permits exactly one simultaneous reset', async () => {
  const unknown = await forgot(randomUUID() + '@example.test');
  assert.deepEqual(unknown, { accepted: true });
  assert.deepEqual(await forgot(), unknown);
  const first = new URL(await mail(email));
  assert.equal(first.pathname, '/km/recover');
  const old = first.hash.slice(1);
  const record = await db.password_reset_tokens.findFirstOrThrow({ where: { user_id: account.id } });
  assert.equal(record.digest, hash(old));
  assert.equal(+record.expires_at - Number(record.issued_at), 1800000);
  await forgot();
  const second = new URL(await mail(email)).hash.slice(1);
  await reset(old, undefined, 400);
  await db.$executeRaw`UPDATE password_reset_tokens SET issued_at=now()-interval '31 min',expires_at=now()-interval '1 min' WHERE user_id=${account.id}::uuid`;
  await reset(second, undefined, 400);
  await forgot();
  const fresh = new URL(await mail(email)).hash.slice(1);
  await call(null, 'auth/login', 'POST', { email, password });
  await call(null, 'auth/login', 'POST', { email, password });
  await reset(fresh, 'short', 400);
  const result = await Promise.all([reset(fresh, undefined, null), reset(fresh, undefined, null)]);
  assert.deepEqual(result.map((r) => r.status).sort(), [204, 400]);
  assert.equal(await db.session.count({ where: { userId: account.id } }), 0);
  await reset(fresh, undefined, 400);
  await call(null, 'auth/login', 'POST', { email, password }, 401);
  await call(null, 'auth/login', 'POST', { email, password: 'changed-password-6789' });
  const logs = await call(admin, 'admin/audit?id=' + account.id);
  assert.equal(logs.items.filter((l) => l.action === 'account.password_reset').length, 1);
  for (const secret of [email, fresh, hash(fresh), password])
    assert.ok(!JSON.stringify(logs).includes(secret));
});

test('only administrators manage customers and suspension permanently revokes sessions and recovery links', async () => {
  for (const token of [customer, manager, null]) {
    for (const path of ['admin/customers', 'admin/audit'])
      await call(token, path, 'GET', undefined, token ? 403 : 401);
    await call(token, 'admin/customers/' + users[0], 'PATCH', { active: false }, token ? 403 : 401);
  }
  for (const id of [users[1], users[3]])
    await call(admin, 'admin/customers/' + id, 'PATCH', { active: false }, 404);
  await call(admin, 'admin/customers/' + users[0], 'PATCH', { active: false, role: 'MANAGER' }, 400);
  const target = (await call(admin, 'admin/customers?q=' + encodeURIComponent(email))).items[0];
  assert.deepEqual(Object.keys(target).sort(), ['active', 'displayName', 'email', 'id', 'preferredLocale']);
  const path = 'admin/customers/' + account.id;
  await db.session.create({
    data: {
      userId: account.id,
      digest: hash('temporary-' + marker),
      expiresAt: new Date(Date.now() + 60000),
    },
  });
  await db.password_reset_tokens.create({
    data: { digest: hash('fixture'), user_id: account.id, expires_at: new Date(Date.now() + 60000) },
  });
  await Promise.all([1, 2].map(() => call(admin, path, 'PATCH', { active: false })));
  assert.equal(await db.password_reset_tokens.count({ where: { user_id: account.id } }), 0);
  assert.equal(await db.session.count({ where: { userId: account.id } }), 0);
  assert.equal((await call(admin, 'admin/customers?status=suspended&q=' + email)).total, 1);
  const query = 'admin/audit?action=account.suspended&id=' + account.id;
  assert.equal((await call(admin, query)).total, 1);
  const pass = (await db.audit_logs.count({
    where: { entity_id: account.id, action: 'account.password_reset' },
  }))
    ? 'changed-password-6789'
    : password;
  await call(null, 'auth/login', 'POST', { email, password: pass }, 401);
  await call(admin, path, 'PATCH', { active: true });
  assert.equal(await db.session.count({ where: { userId: account.id } }), 0);
  await call(null, 'auth/login', 'POST', { email, password: 'changed-password-6789' });
  await call(admin, 'admin/audit?page=0', 'GET', undefined, 400);
  await call(admin, 'admin/audit?id=bad', 'GET', undefined, 400);
});

test('date-filtered booking reports respect Phnom Penh boundaries, avoid category double counting and exclude private fields', async () => {
  const reports = 'reports/overview';
  await call(customer, reports, 'GET', undefined, 403);
  await call(null, reports, 'GET', undefined, 401);
  for (const q of [
    'from=2027-02-29',
    'from=2026-01-02&to=2026-01-01',
    'from=2020-01-01&to=2026-01-01',
    'ownerId=abc',
  ])
    await call(manager, reports + '?' + q, 'GET', undefined, 400);
  const rows = await Promise.all([12, 13, 14].map((d) => wedding(d, true)));
  const r = rows[1];
  const pending = await call(customer, r.cancel, 'POST', { reason: 'PRIVATE CANCELLATION' }, 201);
  const staff = await call(admin, reports);
  assert.ok(staff.workload.pendingCancellations >= 1);
  await call(admin, r.root + '/cancellations/' + pending.id + '/decision', 'POST', { decision: 'APPROVED' });
  const cat = await db.categories.create({
    data: { name_en: 'Other ' + marker, name_km: 'ផ្សេងទៀត' + marker },
  });
  categories.push(cat.id);
  await db.shop_categories.create({ data: { category_id: cat.id, shop_id: shops[0] } });
  for (const [i, time] of ['2040-03-09T17:00Z', '2040-03-10T16:59Z', '2040-03-10T17:00Z'].entries()) {
    await db.bookings.update({ where: { id: rows[i].bookingId }, data: { created_at: new Date(time) } });
  }
  const body = await call(manager, reports + '?from=2040-03-10&to=2040-03-10');
  assert.equal(body.workload, undefined);
  assert.deepEqual(body.totals, {
    requests: 2,
    converted: 2,
    cancelled: 1,
    completed: 0,
    agreedUsd: '151.25',
    conversionRate: 100,
    cancellationRate: 50,
  });
  assert.deepEqual(body.trend, [{ date: '2040-03-10', requests: 2, converted: 2, cancelled: 1 }]);
  assert.equal(body.shops[0].requests, 2);
  assert.equal(body.services.length, 1);
  assert.equal(body.services[0].requests, 2);
  assert.equal(body.categories.length, 2);
  assert.equal(body.categories[0].requests, 2);
  assert.doesNotMatch(JSON.stringify(body), /PRIVATE|@example|guest|expense|ownerId|eventId|bookingId/i);
  const empty = await call(manager, reports + '?from=2040-04-10&to=2040-04-10');
  assert.equal(empty.totals.conversionRate, 0);
  assert.equal(empty.totals.agreedUsd, '0.00');
  const log = await call(admin, 'admin/audit?id=' + r.bookingId);
  assert.deepEqual(log.items.map((l) => l.action).reverse(), [
    'booking.requested',
    'booking.verifying',
    'booking.offered',
    'booking.confirmed',
    'booking.cancelled',
  ]);
  assert.ok(log.items.every((l) => typeof l.id === 'string'));
});

test('database rejects invalid preferences and incorrectly formed or overlong recovery grants', async () => {
  await assert.rejects(
    db.$executeRaw`UPDATE users SET preferred_locale='xx' WHERE id=${users[0]}::uuid`,
    (e) => e.meta?.code === '23514',
  );
  for (const [value, minutes] of [
    ['invalid', 20],
    [hash('overlong'), 31],
  ]) {
    await assert.rejects(
      db.$executeRaw`INSERT INTO password_reset_tokens(user_id,digest,issued_at,expires_at) VALUES(${users[0]}::uuid,${value},now(),now()+${minutes}*interval '1 minute')`,
      (e) => e.meta?.code === '23514',
    );
  }
});
