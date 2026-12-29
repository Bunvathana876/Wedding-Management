import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sprint5Fixtures } from './sprint5-fixtures.mjs';

const { setup, call, wedding, cleanup, db, users } = sprint5Fixtures();
let customer, other, admin, manager, resourceId, packageId;
before(async () => {
  ({ customer, other, admin, manager, resourceId, packageId } = await setup());
});
after(cleanup);
const get = (path) => call(customer, path);
const post = (path, data, status = 201) => call(customer, path, 'POST', data, status);
const patch = (path, data, status = 200, revision) => call(customer, path, 'PATCH', data, status, revision);
const del = (path, status = 200) => call(customer, path, 'DELETE', undefined, status);
const decide = (root, id, decision, status = 200) =>
  call(
    admin,
    root + '/cancellations/' + id + '/decision',
    'POST',
    { decision, note: 'Reviewed by phone' },
    status,
  );
const slot = (booking_id) => db.resource_reservations.findUnique({ where: { booking_id } });
const reason = { reason: 'Family date changed' };
const planned = { category: 'Photography', amountUsd: '300.13' };
const spending = (allocationId) => ({
  allocationId,
  note: 'Deposit',
  spentOn: '2024-02-29',
  amountUsd: '100.10',
});

test('confirmed cancellation keeps its reservation until approval, with scoped, retry-safe decisions', async () => {
  const { cancel, root, bookingId, interval, id } = await wedding(10, true);
  const held = await slot(bookingId);
  assert.ok(held);
  await call(other, cancel, 'POST', reason, 404);
  for (const role of [manager, admin]) await call(role, cancel, 'POST', reason, 403);
  for (const data of [{ reason: ' ' }, { reason: 'x'.repeat(501) }, { ...reason, decision: 'APPROVED' }])
    await post(cancel, data, 400);
  const results = await Promise.all([post(cancel, reason, null), post(cancel, reason, null)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  const first = results.find((r) => r.status === 201).result;
  const decision = root + '/cancellations/' + first.id + '/decision';
  for (const role of [customer, manager, other])
    await call(role, decision, 'POST', { decision: 'APPROVED' }, 403);
  await call(admin, decision, 'POST', { decision: 'REJECTED' }, 400);
  await decide(root, randomUUID(), 'APPROVED', 404);
  assert.equal((await call(admin, root + '/complete', 'POST', {}, 409)).message, 'CANCELLATION_PENDING');
  assert.equal((await get('weddings/' + id + '/events/' + interval.eventId)).scheduleLocked, true);
  const block = { resourceId, reason: 'Closed', startsAt: interval.startsAt, endsAt: interval.endsAt };
  await call(admin, 'admin/bookings/blocks', 'POST', block, 409);
  assert.equal((await slot(bookingId)).id, held.id);
  const current = async () => (await get('bookings')).find((b) => b.id === bookingId);
  assert.equal((await current()).status, 'CONFIRMED');
  await decide(root, first.id, 'REJECTED');
  assert.equal((await slot(bookingId)).id, held.id);
  assert.equal((await current()).cancellations[0].note, 'Reviewed by phone');
  const second = await post(cancel, { reason: 'Please check again' });
  await decide(root, first.id, 'APPROVED', 409);
  assert.equal((await slot(bookingId)).id, held.id);
  await call(admin, root + '/cancellations/' + second.id + '/decision', 'POST', { decision: 'APPROVED' });
  assert.equal(await slot(bookingId), null);
  const row = await current();
  assert.equal(row.status, 'CANCELLED');
  assert.equal(row.agreedUsd, '151.25');
  assert.deepEqual(
    row.cancellations.map((c) => c.decision),
    ['APPROVED', 'REJECTED'],
  );
  assert.equal(row.history.filter((h) => h.status === 'CANCELLED').length, 1);
  assert.equal((await get('weddings/' + id + '/events/' + interval.eventId)).scheduleLocked, false);
  const stored = await db.cancellation_requests.findUniqueOrThrow({ where: { id: second.id } });
  assert.equal(stored.requested_by, users[0]);
  assert.equal(stored.decided_by, users[1]);
  assert.ok(stored.decided_at >= stored.requested_at);
  await assert.rejects(
    db.bookings.update({ where: { id: bookingId }, data: { agreed_usd: 1 } }),
    /Cannot change the agreed booking price/,
  );
  await post(cancel, reason, 409);
  await call(admin, 'admin/bookings/blocks', 'POST', block, 201);
});

test('simultaneous opposing decisions commit once and preserve consistent status, history and capacity', async () => {
  const { root, cancel, bookingId } = await wedding(11, true);
  const { id } = await post(cancel, reason);
  const results = await Promise.all(['APPROVED', 'REJECTED'].map((d) => decide(root, id, d, null)));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const approved = results.find((r) => r.status === 200).result.decision === 'APPROVED';
  const row = await db.bookings.findUniqueOrThrow({ where: { id: bookingId } });
  assert.equal(row.status, approved ? 'CANCELLED' : 'CONFIRMED');
  assert.equal(!!(await slot(bookingId)), !approved);
  assert.equal(
    await db.booking_history.count({ where: { booking_id: bookingId, to_status: 'CANCELLED' } }),
    approved ? 1 : 0,
  );
  assert.equal(
    await db.audit_logs.count({ where: { entity_id: id, action: { startsWith: 'CANCELLATION_' } } }),
    1,
  );
});

test('budget totals, exact cents, category warnings, edits, moves and safe deletes', async () => {
  const { budget } = await wedding(12);
  assert.equal((await get(budget)).totalUsd, null);
  await post(budget + '/allocations', planned, 409);
  const start = await patch(budget, { totalUsd: '300.20' });
  assert.equal(start.remainingUsd, '300.20');
  const {
    allocations: [a],
  } = await post(budget + '/allocations', planned);
  await post(budget + '/allocations', { category: '  PHOTOGRAPHY ', amountUsd: 50 }, 409);
  const b = await post(budget + '/allocations', { category: 'ម្ហូប', amountUsd: 100 });
  const food = b.allocations.find((r) => r.id !== a.id);
  assert.equal(b.allocatedUsd, '400.13');
  assert.equal(b.unallocatedUsd, '-99.93');
  assert.equal(b.overAllocated, true);
  const {
    expenses: [one],
  } = await post(budget + '/expenses', spending(a.id));
  const two = await post(budget + '/expenses', {
    ...spending(food.id),
    spentOn: '2024-03-01',
    amountUsd: '200.11',
  });
  assert.equal(two.expenses[1].spentOn, '2024-02-29');
  assert.equal(two.spentUsd, '300.21');
  assert.equal(two.remainingUsd, '-0.01');
  assert.ok(two.overSpent && two.allocations.find((r) => r.id === food.id).overSpent);
  await del(budget + '/allocations/' + a.id, 409);
  const moved = await patch(budget + '/expenses/' + one.id, { ...spending(food.id), amountUsd: '0.10' });
  assert.equal(moved.spentUsd, '200.21');
  assert.equal(moved.overSpent, false);
  await del(budget + '/allocations/' + a.id);
  const renamed = await patch(budget + '/allocations/' + food.id, { category: 'Dinner', amountUsd: '210' });
  assert.equal(renamed.allocations[0].remainingUsd, '9.79');
  assert.equal(renamed.overAllocated, false);
  const result = await del(budget + '/expenses/' + one.id);
  assert.equal(result.spentUsd, '200.11');
  assert.equal(result.remainingUsd, '100.09');
});

test('finance routes isolate weddings, staff, other owners and read-only projects', async () => {
  const { budget, id } = await wedding(13);
  const second = await wedding(14, true);
  const category = budget + '/allocations',
    expenses = budget + '/expenses';
  await patch(budget, { totalUsd: 100 });
  const {
    allocations: [a],
  } = await post(category, planned);
  const {
    expenses: [entry],
  } = await post(expenses, spending(a.id));
  for (const [token, status] of [
    [null, 401],
    [other, 404],
    [admin, 403],
    [manager, 403],
  ]) {
    await call(token, budget, 'GET', undefined, status);
    await call(token, budget, 'PATCH', { totalUsd: 5 }, status);
    await call(token, expenses, 'POST', spending(a.id), status);
    await call(token, category + '/' + a.id, 'PATCH', planned, status);
    await call(token, expenses + '/' + entry.id, 'DELETE', undefined, status);
  }
  await patch(second.budget, { totalUsd: 100 });
  await post(second.budget + '/expenses', spending(a.id), 404);
  await patch(second.budget + '/allocations/' + a.id, planned, 404);
  await del(second.budget + '/expenses/' + entry.id, 404);
  await post(expenses, { ...spending(a.id), bookingId: second.bookingId }, 404);
  await assert.rejects(
    db.expenses.update({ where: { id: entry.id }, data: { booking_id: second.bookingId } }),
    /same wedding/,
  );
  await patch('weddings/' + id + '/status', { status: 'ARCHIVED' });
  await del(expenses + '/' + entry.id, 409);
  await patch(budget, { totalUsd: 50 }, 409);
  assert.equal((await get(budget)).spentUsd, '100.10');
});

test('linked spending stays separate from agreed amounts and survives approved cancellation', async () => {
  const { budget, bookingId, cancel, root, interval } = await wedding(15, true);
  const original = await patch(budget, { totalUsd: 500 });
  assert.equal(original.confirmedUsd, '151.25');
  assert.equal(original.spentUsd, '0.00');
  const {
    allocations: [a],
  } = await post(budget + '/allocations', planned);
  assert.equal(original.outstandingUsd, '151.25');
  const data = { ...spending(a.id), bookingId, note: 'Private receipt', deposit: true };
  await post(budget + '/expenses', { ...data, deposit: 'yes' }, 400);
  const linked = await post(budget + '/expenses', data);
  assert.equal(linked.remainingUsd, '399.90');
  assert.equal(linked.depositsUsd, '100.10');
  assert.equal(linked.outstandingUsd, '51.15');
  assert.equal(linked.bookings[0].paidUsd, '100.10');
  const extra = await post(budget + '/expenses', { ...data, deposit: false, amountUsd: '52' });
  assert.equal(extra.spentUsd, '152.10');
  assert.equal(extra.depositsUsd, '100.10');
  assert.equal(extra.outstandingUsd, '0.00');
  await del(budget + '/expenses/' + extra.expenses.find((e) => !e.deposit).id);
  assert.equal(linked.confirmedUsd, '151.25');
  assert.equal(linked.completedUsd, '0.00');
  assert.doesNotMatch(JSON.stringify(await call(admin, 'admin/bookings')), /Private receipt/);
  const request = await post(cancel, reason);
  await decide(root, request.id, 'APPROVED');
  const cancelled = await get(budget);
  assert.equal(cancelled.spentUsd, '100.10');
  assert.equal(cancelled.depositsUsd, '100.10');
  assert.equal(cancelled.outstandingUsd, '0.00');
  assert.equal(cancelled.confirmedUsd, '0.00');
  assert.equal(cancelled.expenses[0].bookingId, bookingId);
  assert.equal(cancelled.bookings[0].status, 'CANCELLED');
  await post(budget + '/expenses', data, 404);
  await patch(budget + '/expenses/' + linked.expenses[0].id, { ...data, bookingId: null });
  const old = await db.bookings.findUniqueOrThrow({ where: { id: bookingId } });
  const completed = await db.bookings.create({
    data: {
      event_id: interval.eventId,
      package_id: old.package_id,
      resource_id: resourceId,
      starts_at: old.starts_at,
      ends_at: old.ends_at,
      status: 'COMPLETED',
      agreed_usd: 300,
      offer_expires_at: old.offer_expires_at,
    },
  });
  await post('bookings/' + completed.id + '/cancellations', reason, 409);
  const fulfilled = await post(budget + '/expenses', { ...data, bookingId: completed.id, amountUsd: '0.20' });
  assert.equal(fulfilled.completedUsd, '300.00');
  assert.equal(fulfilled.spentUsd, '100.30');
  assert.equal(fulfilled.remainingUsd, '399.70');
});

test('invalid amounts, calendar dates, and competing revisions cannot corrupt the budget', async () => {
  const { budget } = await wedding(16);
  for (const totalUsd of [-1, '1.001', '1e3', '10000000000', 'NaN', null])
    await patch(budget, { totalUsd }, 400);
  const row = await patch(budget, { totalUsd: '0.00' });
  const edits = await Promise.all([1, 2].map((totalUsd) => patch(budget, { totalUsd }, null, row.revision)));
  assert.deepEqual(edits.map((r) => r.status).sort(), [200, 409]);
  const {
    allocations: [a],
  } = await post(budget + '/allocations', planned);
  for (const invalid of [
    { amountUsd: 0 },
    { amountUsd: '0.001' },
    { note: '   ' },
    { spentOn: '2025-02-29' },
    { weddingId: randomUUID() },
  ])
    await post(budget + '/expenses', { ...spending(a.id), ...invalid }, 400);
  assert.equal((await get(budget)).spentUsd, '0.00');
  await assert.rejects(
    db.expenses.create({ data: { allocation_id: a.id, note: 'bad', spent_on: new Date(), amount_usd: 0 } }),
    /check constraint/i,
  );
});

test('fulfillment and a cancellation request serialize on the confirmed booking', async () => {
  const { interval } = await wedding(17);
  const times = { starts_at: new Date('2023-04-17T01:00Z'), ends_at: new Date('2023-04-17T02:00Z') };
  await db.events.update({ where: { id: interval.eventId }, data: times });
  const row = await db.bookings.create({
    data: {
      event_id: interval.eventId,
      package_id: packageId,
      resource_id: resourceId,
      ...times,
      status: 'CONFIRMED',
      agreed_usd: '260',
      confirmed_at: new Date('2023-04-14'),
      offer_expires_at: new Date('2023-04-15'),
    },
  });
  await db.resource_reservations.create({ data: { resource_id: resourceId, booking_id: row.id, ...times } });
  const root = 'admin/bookings/' + row.id;
  const cancel = 'bookings/' + row.id + '/cancellations';
  const [fulfill, request] = await Promise.all([
    call(admin, root + '/complete', 'POST', {}, null),
    post(cancel, reason, null),
  ]);
  assert.ok(
    (fulfill.status === 200 && request.status === 409) || (fulfill.status === 409 && request.status === 201),
  );
  if (request.status === 201) {
    await decide(root, request.result.id, 'REJECTED');
    await call(admin, root + '/complete', 'POST', {});
  }
  await post(cancel, reason, 409);
  assert.equal((await db.bookings.findUniqueOrThrow({ where: { id: row.id } })).status, 'COMPLETED');
  assert.ok(await slot(row.id));
  assert.equal(await db.cancellation_requests.count({ where: { booking_id: row.id, decision: null } }), 0);
});
