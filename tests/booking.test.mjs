import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { bookingFixtures } from './booking-fixtures.mjs';

const { db, users, session, cleanup, catalog, event } = bookingFixtures();
const base = process.env.TEST_API_URL || 'http://127.0.0.1:4000/api/';
let admin, customer, other, manager, resourceId, packageId, shopId;
before(async () => {
  admin = await session('ADMIN');
  customer = await session('CUSTOMER');
  other = await session('CUSTOMER');
  manager = await session('MANAGER');
  ({ resourceId, packageId, shopId } = await catalog());
});
after(cleanup);
async function call(token, path, body, status = 200, method = body ? 'POST' : 'GET') {
  const headers = { origin: process.env.WEB_ORIGIN };
  if (token) headers.cookie = 'wm_session=' + token;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(new URL(path, base), { method, headers, body: JSON.stringify(body) });
  const result = response.status === 204 ? null : await response.json();
  if (status === null) return { status: response.status, result };
  assert.equal(response.status, status, method + ' ' + path + ' ' + JSON.stringify(result).slice(0, 350));
  return result;
}
const path = (id, action) => 'admin/bookings/' + id + '/' + action;
const accept = (id, status) => call(customer, 'bookings/' + id + '/accept', {}, status);
const quote = () => ({ resourceId, priceUsd: '212.35', shopVerified: true });
const request = async (day) => ({ packageId, ...(await event(users[1], day)) });
async function offer(day, token = customer) {
  const data = { packageId, ...(await event(token === customer ? users[1] : users[2], day)) };
  const { id } = await call(token, 'bookings', data, 201);
  await call(admin, path(id, 'verify'), {});
  await call(admin, path(id, 'offer'), quote());
  return { id, ...data };
}
const history = async (id) =>
  (await db.booking_history.findMany({ where: { booking_id: id }, orderBy: { id: 'asc' } })).map(
    (h) => h.to_status,
  );

test('requests enforce ownership, event windows, published eligibility and role boundaries', async () => {
  const data = await request(1);
  await call(null, 'bookings', undefined, 401);
  for (const token of [customer, manager]) {
    await call(token, 'admin/bookings', undefined, 403);
    await call(token, 'admin/bookings/blocks', undefined, 403);
  }
  for (const token of [admin, manager]) await call(token, 'bookings', data, 403);
  await call(other, 'bookings', data, 404);
  for (const patch of [
    { resourceId },
    { agreedUsd: 10 },
    { startsAt: '2035-04-01T09:00' },
    { endsAt: data.startsAt },
    { endsAt: '2035-04-01T06:00Z' },
  ])
    await call(customer, 'bookings', { ...data, ...patch }, 400);
  await db.shops.update({ where: { id: shopId }, data: { published: false } });
  await call(customer, 'bookings', data, 409);
  await db.shops.update({ where: { id: shopId }, data: { published: true } });
  const results = await Promise.all([1, 2].map(() => call(customer, 'bookings', data, null)));
  assert.deepEqual(results.map((x) => x.status).sort(), [201, 409]);
  const { id } = results.find((x) => x.status === 201).result;
  await call(other, 'bookings/' + id + '/accept', {}, 404);
  await call(other, 'bookings/' + id + '/cancel', {}, 404);
  assert.deepEqual(await call(other, 'bookings'), []);
  await call(customer, path(id, 'verify'), {}, 403);
  await call(manager, path(id, 'availability'), undefined, 403);
  await call(admin, path(id, 'offer'), quote(), 409);
  await accept(id, 409);
  const record = (await call(admin, 'admin/bookings')).find((x) => x.id === id);
  assert.ok(record.customerEmail);
  assert.doesNotMatch(JSON.stringify(record), /Private|passwordHash|ownerId/);
  await call(admin, path(id, 'reject'), { reason: '  ' }, 400);
  await call(admin, path(id, 'reject'), { reason: 'Shop closed' });
  assert.deepEqual(await history(id), ['REQUESTED', 'REJECTED']);
  const retry = await call(customer, 'bookings', data, 201);
  await call(customer, 'bookings/' + retry.id + '/cancel', {});
  await call(admin, path(retry.id, 'verify'), {}, 409);
});

test('admin verifies with shop, acceptance rechecks eligibility and snapshots price exactly once', async () => {
  const { id } = await call(customer, 'bookings', await request(2), 201);
  await call(admin, path(id, 'verify'), {});
  for (const patch of [
    { priceUsd: '1.001' },
    { priceUsd: -1 },
    { shopVerified: false },
    { offerExpiresAt: new Date() },
  ])
    await call(admin, path(id, 'offer'), { ...quote(), ...patch }, 400);
  await call(admin, path(id, 'offer'), { ...quote(), resourceId: randomUUID() }, 409);
  const offer = await call(admin, path(id, 'offer'), quote());
  assert.ok(Math.abs(Date.parse(offer.offerExpiresAt) - Date.now() - 48 * 3600000) < 30000);
  assert.equal(await db.resource_reservations.count({ where: { booking_id: id } }), 0);
  await call(admin, path(id, 'offer'), quote(), 409);
  await call(customer, 'bookings/' + id + '/accept', { priceUsd: 1 }, 400);
  await db.resources.update({ where: { id: resourceId }, data: { active: false } });
  await accept(id, 409);
  await db.resources.update({ where: { id: resourceId }, data: { active: true } });
  await db.packages.update({ where: { id: packageId }, data: { advertised_usd: 1000 } });
  const results = await Promise.all([accept(id), accept(id)]);
  assert.ok(results.every((x) => x.status === 'CONFIRMED' && x.agreedUsd === '212.35'));
  const mine = (await call(customer, 'bookings')).find((b) => b.id === id);
  assert.equal(mine.agreedUsd, '212.35');
  assert.ok(mine.confirmedAt && mine.verifiedAt);
  assert.ok(!('resource' in mine) && !('customerEmail' in mine));
  const actors = await db.booking_history.findMany({ where: { booking_id: id }, orderBy: { id: 'asc' } });
  assert.deepEqual(
    actors.map((a) => a.actor_id),
    [users[1], users[0], users[0], users[1]],
  );
  const reservation = await db.resource_reservations.findUniqueOrThrow({ where: { booking_id: id } });
  await call(admin, 'admin/bookings/blocks/' + reservation.id, undefined, 404, 'DELETE');
  await call(customer, 'bookings/' + id + '/cancel', {}, 409);
  await call(admin, path(id, 'complete'), {}, 409);
  await assert.rejects(
    db.bookings.update({ where: { id }, data: { agreed_usd: 1 } }),
    /Cannot change the agreed booking price/,
  );
  assert.deepEqual(await history(id), ['REQUESTED', 'VERIFYING', 'OFFERED', 'CONFIRMED']);
});

test('overlapping offers can coexist but only one owner can secure the time', async () => {
  const first = await offer(3);
  const second = await offer(3, other);
  await accept(second.id, 404);
  const result = await Promise.all([
    accept(first.id, null),
    call(other, 'bookings/' + second.id + '/accept', {}, null),
  ]);
  assert.deepEqual(result.map((x) => x.status).sort(), [200, 409]);
  const loser = [first, second][result.findIndex((x) => x.status === 409)];
  assert.deepEqual(await history(loser.id), ['REQUESTED', 'VERIFYING', 'OFFERED']);
  assert.equal((await call(admin, path(loser.id, 'availability')))[0].available, false);
  assert.equal(
    await db.resource_reservations.count({ where: { booking_id: { in: [first.id, second.id] } } }),
    1,
  );
});

test('a competing offer shows only slot occupancy until cancellation approval releases it', async () => {
  const first = await offer(12);
  const second = await offer(12, other);
  const preview = async () => (await call(other, 'bookings')).find((row) => row.id === second.id);
  assert.equal((await preview()).slotOccupied, false);
  await accept(first.id);
  const unavailable = await preview();
  assert.equal(unavailable.status, 'OFFERED');
  assert.equal(unavailable.slotOccupied, true);
  assert.ok(!('resource' in unavailable) && !('customerEmail' in unavailable));
  assert.ok(!JSON.stringify(unavailable).includes(first.id));
  assert.equal((await call(other, 'bookings/' + second.id + '/accept', {}, 409)).message, 'SLOT_TAKEN');
  const cancellation = await call(
    customer,
    'bookings/' + first.id + '/cancellations',
    { reason: 'New date' },
    201,
  );
  assert.equal((await preview()).slotOccupied, true);
  await call(admin, path(first.id, 'cancellations/' + cancellation.id + '/decision'), {
    decision: 'APPROVED',
  });
  assert.equal((await preview()).slotOccupied, false);
  await call(other, 'bookings/' + second.id + '/accept', {});
  assert.equal((await preview()).status, 'CONFIRMED');
});

test('manual blocks compete atomically, prevent an offer, and allow touching intervals', async () => {
  const { id, startsAt, endsAt } = await offer(4);
  const url = 'admin/bookings/blocks';
  const block = { resourceId, startsAt, endsAt, reason: 'Shop holiday' };
  const result = await Promise.all([call(admin, url, block, null), accept(id, null)]);
  assert.equal(result.filter((x) => [200, 201].includes(x.status)).length, 1);
  assert.equal(result.filter((x) => x.status === 409 && x.result.message === 'SLOT_TAKEN').length, 1);
  const adjacent = await call(admin, url, { ...block, startsAt: endsAt, endsAt: '2035-04-04T06:00Z' }, 201);
  await call(admin, url + '/' + adjacent.id, undefined, 204, 'DELETE');
  const data = await request(5);
  const { id: requestId } = await call(customer, 'bookings', data, 201);
  const manual = await call(admin, url, { ...block, startsAt: data.startsAt, endsAt: data.endsAt }, 201);
  await call(admin, path(requestId, 'verify'), {});
  await call(admin, path(requestId, 'offer'), quote(), 409);
  await call(admin, url + '/' + manual.id, undefined, 204, 'DELETE');
  assert.equal((await call(admin, path(requestId, 'availability')))[0].available, true);
});

test('only overlapping manual blocks hide confirmation, without disclosing the block reason', async () => {
  const { id, startsAt, endsAt } = await offer(13);
  const preview = async () => (await call(customer, 'bookings')).find((row) => row.id === id);
  const url = 'admin/bookings/blocks';
  const data = { resourceId, reason: 'Private shop note' };
  await call(admin, url, { ...data, startsAt: endsAt, endsAt: '2035-04-13T07:00Z' }, 201);
  assert.equal((await preview()).slotOccupied, false);
  const block = await call(admin, url, { ...data, startsAt, endsAt: '2035-04-13T02:01Z' }, 201);
  const held = await preview();
  assert.equal(held.slotOccupied, true);
  assert.ok(!JSON.stringify(held).includes(data.reason));
  await call(admin, url + '/' + block.id, undefined, 204, 'DELETE');
  assert.equal((await preview()).slotOccupied, false);
});

test('expiry records one transition, releases the planning lock and never reserves a slot', async () => {
  const { id, eventId } = await offer(6);
  await db.bookings.update({ where: { id }, data: { offer_expires_at: new Date(Date.now() - 1000) } });
  const event = await db.events.findUniqueOrThrow({ where: { id: eventId } });
  const detail = await call(customer, 'weddings/' + event.wedding_id + '/events/' + eventId);
  assert.equal(detail.scheduleLocked, false);
  assert.equal((await accept(id, 409)).message, 'EXPIRED');
  assert.deepEqual(await history(id), ['REQUESTED', 'VERIFYING', 'OFFERED', 'EXPIRED']);
  assert.equal(await db.resource_reservations.count({ where: { booking_id: id } }), 0);
});

test('administrator can record fulfillment only after service ends', async () => {
  const data = await request(7);
  const row = await db.bookings.create({
    data: {
      package_id: packageId,
      event_id: data.eventId,
      resource_id: resourceId,
      starts_at: new Date('2022-01-01'),
      ends_at: new Date('2022-01-02'),
      status: 'CONFIRMED',
      agreed_usd: 200,
      offer_expires_at: new Date('2021-12-31'),
    },
  });
  await call(customer, path(row.id, 'complete'), {}, 403);
  assert.equal((await call(admin, path(row.id, 'complete'), {})).status, 'COMPLETED');
  assert.deepEqual(await history(row.id), ['COMPLETED']);
});

test('a deadline reached while acceptance waits for the booking lock rolls back the reservation', async () => {
  const { id } = await offer(8);
  let waiting;
  await db.$transaction(async (tx) => {
    // Keep the previous future deadline visible to the API's initial expiry sweep.
    // Commit the expired version only after the acceptance reaches its row lock.
    await tx.$executeRaw`UPDATE bookings SET offer_expires_at=clock_timestamp()-interval '1 second' WHERE id=${id}::uuid`;
    waiting = accept(id, null);
    const timeout = Date.now() + 3000;
    while (Date.now() < timeout) {
      const [row] = await tx.$queryRaw`SELECT EXISTS (
        SELECT FROM pg_locks WHERE NOT granted AND pg_backend_pid()=ANY(pg_blocking_pids(pid))
      ) AS blocked`;
      if (row.blocked) return;
      await new Promise((resolve) => setTimeout(resolve, 15));
    }
    assert.fail('The acceptance did not reach the lock');
  });
  const outcome = await waiting;
  assert.equal(outcome.status, 409);
  assert.equal(outcome.result.message, 'EXPIRED');
  assert.equal(await db.resource_reservations.count({ where: { booking_id: id } }), 0);
  await call(customer, 'bookings');
  assert.deepEqual(await history(id), ['REQUESTED', 'VERIFYING', 'OFFERED', 'EXPIRED']);
});

test('near-term offers expire at service start and owners can withdraw before confirmation', async () => {
  const data = await request(9);
  data.startsAt = new Date(Date.now() + 3600000).toISOString();
  data.endsAt = new Date(Date.now() + 7200000).toISOString();
  await db.events.update({
    where: { id: data.eventId },
    data: { starts_at: data.startsAt, ends_at: data.endsAt },
  });
  const { id } = await call(customer, 'bookings', data, 201);
  await call(admin, path(id, 'verify'), {});
  const result = await call(admin, path(id, 'offer'), quote());
  assert.equal(result.offerExpiresAt, data.startsAt);
  await call(customer, 'bookings/' + id + '/cancel', {});
  await accept(id, 409);
  assert.deepEqual(await history(id), ['REQUESTED', 'VERIFYING', 'OFFERED', 'CANCELLED']);
  assert.equal(await db.resource_reservations.count({ where: { booking_id: id } }), 0);
});
