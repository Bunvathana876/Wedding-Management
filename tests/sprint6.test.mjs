import { readFile } from 'node:fs/promises';
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { sprint5Fixtures } from './sprint5-fixtures.mjs';

const { db, setup, call, wedding, cleanup } = sprint5Fixtures();
let customer, admin, manager, other;
before(async () => {
  ({ customer, admin, manager, other } = await setup());
});
after(cleanup);
const get = (path, status = 200) => call(customer, path, 'GET', undefined, status);
const create = (path, data, status = 201, revision) => call(customer, path, 'POST', data, status, revision);
const patch = (path, data, status = 200, revision) => call(customer, path, 'PATCH', data, status, revision);
const del = (path, status = 200) => call(customer, path, 'DELETE', undefined, status);
const anon = (token, response, status = 200) =>
  call(
    null,
    'rsvp/' + (response ? 'respond' : 'preview'),
    'POST',
    response ? { token, response } : { token },
    status,
  );
const future = () => ({ expiresAt: new Date(Date.now() + 86400000).toISOString() });
const pathFor = async (day) => 'weddings/' + (await wedding(day)).id;
const day = (offset) => new Date(Date.now() + 7 * 3600000 + offset * 86400000).toISOString().slice(0, 10);

test('a bearer link exposes only one invitation, rotates and revokes without losing attendance', async () => {
  const path = await pathFor(1);
  await patch(path, {
    partnerOne: 'Sokha',
    partnerTwo: 'Dara',
    weddingDate: '2035-04-01',
    location: 'Kampot',
  });
  const list = path + '/guests';
  const guest = (await create(list, { name: 'សុភា', email: 's@example.test' })).guests[0];
  await create(list, { name: 'Private guest' });
  const guestPath = list + '/' + guest.id,
    issue = guestPath + '/invitation';
  await create(issue, { expiresAt: '2020-01-01T00:00Z' }, 400);
  await create(issue, { expiresAt: '2035-04-01T10:00' }, 400);
  const { token } = await create(issue, future());
  const record = await db.invitations.findUniqueOrThrow({ where: { guest_id: guest.id } });
  assert.match(token, /^[0-9a-f]{64}$/);
  assert.equal(record.token_digest, createHash('sha256').update(token).digest('hex'));
  assert.ok(!JSON.stringify(record).includes(token));
  const visible = await anon(token);
  assert.deepEqual(
    Object.keys(visible).sort(),
    ['design', 'program', 'guest', 'partnerOne', 'partnerTwo', 'weddingDate', 'location', 'expiresAt', 'response'].sort(),
  );
  assert.deepEqual(visible.program, []);
  const event = (await get(list)).events[0];
  await db.events.create({ data: {
    wedding_id: path.split('/')[1], name: 'Private dinner',
    starts_at: new Date('2035-04-01T10:00Z'), ends_at: new Date('2035-04-01T12:00Z'),
  } });
  const settings = { theme: 'floral', en: 'Hello', km: 'សួស្តី', events: [event.id] };
  await call(other, list + '/design', 'PATCH', settings, 404);
  const image = await readFile('apps/web/public/wedding/bouquet.webp');
  for (const invalid of [Buffer.from('fake'), Buffer.alloc(65537), Buffer.from('<svg/>')]) {
    await patch(list + '/design', { ...settings, cover: invalid.toString('base64') }, 400);
  }
  await patch(list + '/design', { ...settings, cover: image.toString('base64') });
  await call(other, list, 'GET', undefined, 404);
  const privateEvent = await wedding(24);
  await patch(list + '/design', { ...settings, events: [privateEvent.interval.eventId] }, 400);
  const published = await anon(token);
  assert.deepEqual(published.program, [{ name: event.name, starts_at: event.starts_at,
    ends_at: event.ends_at, location: event.location }]);
  await patch(list + '/design', { ...settings, events: [] });
  assert.deepEqual((await anon(token)).program, []);
  assert.equal(published.design.km, settings.km);
  assert.equal(Buffer.from(published.design.cover, 'base64').toString('ascii', 8, 12), 'WEBP');
  assert.equal(visible.guest, 'សុភា');
  assert.equal(visible.weddingDate, '2035-04-01');
  assert.doesNotMatch(JSON.stringify(visible), /@|Private|ownerId|digest/);
  const mine = JSON.stringify(await get(list));
  assert.ok(!mine.includes(token) && !mine.includes(record.token_digest));
  await call(null, 'rsvp/respond', 'POST', { token, guestId: guest.id, response: 'ATTENDING' }, 400);
  await anon(token, 'MAYBE', 400);
  // A legacy undecided answer stays intact on read and counts toward pending.
  await db.invitations.update({
    where: { guest_id: guest.id },
    data: { response: 'MAYBE', responded_at: new Date() },
  });
  assert.deepEqual((await get(list)).counts, { total: 2, ATTENDING: 0, DECLINED: 0, PENDING: 2 });
  assert.equal((await anon(token)).response, null);
  assert.equal((await db.invitations.findUniqueOrThrow({ where: { guest_id: guest.id } })).response, 'MAYBE');
  await call(null, 'rsvp/pass', 'POST', { token }, 409);
  await anon(token, 'ATTENDING');
  await anon(token, 'ATTENDING');
  const issued = await call(null, 'rsvp/pass', 'POST', { token });
  assert.match(issued.pass, /^[0-9a-f]{48}$/);
  assert.equal(issued.expiresAt, '2035-04-01T23:00:00.000Z');
  const passRow = () => db.guest_passes.findUniqueOrThrow({ where: { guest_id: guest.id } });
  assert.equal((await passRow()).token_digest, createHash('sha256').update(issued.pass).digest('hex'));
  const replacement = await call(null, 'rsvp/pass', 'POST', { token });
  assert.notEqual(replacement.pass, issued.pass);
  assert.equal((await passRow()).token_digest, createHash('sha256').update(replacement.pass).digest('hex'));
  assert.deepEqual((await get(list)).counts, { total: 2, ATTENDING: 1, DECLINED: 0, PENDING: 1 });
  const notices = (await get('notifications')).filter((n) => n.label === 'សុភា');
  assert.equal(notices.length, 1);
  assert.equal(notices[0].key, 'RSVP_ATTENDING');
  await anon(token, 'DECLINED');
  assert.ok((await passRow()).revoked_at);
  const rotated = await create(issue, future());
  await anon(token, 'ATTENDING', 404);
  assert.equal((await anon(rotated.token)).response, 'DECLINED');
  const revoked = await del(issue);
  assert.equal(revoked.counts.DECLINED, 1);
  await anon(rotated.token, undefined, 404);
  await patch(guestPath + '/response', { response: 'ATTENDING' });
  const { token: next } = await create(issue, future());
  assert.equal((await anon(next)).response, 'ATTENDING');
  await db.invitations.update({
    where: { guest_id: guest.id },
    data: { expires_at: new Date(Date.now() - 1000) },
  });
  await anon(next, 'DECLINED', 404);
  assert.equal((await get(list)).guests.find((g) => g.id === guest.id).link, 'EXPIRED');
  const final = await create(issue, future());
  await del(guestPath);
  await anon(final.token, undefined, 404);
  assert.equal((await get(list)).counts.total, 1);
});

test('guest and task mutations enforce roles, parent scope, revisions and project lifecycle', async () => {
  const path = await pathFor(2),
    second = await pathFor(3);
  for (const suffix of ['/guests', '/tasks']) {
    for (const [token, code] of [
      [null, 401],
      [admin, 403],
      [manager, 403],
      [other, 404],
    ]) {
      await call(token, path + suffix, 'GET', undefined, code);
      await call(token, path + suffix, 'POST', { name: 'X' }, code);
    }
  }
  const list = path + '/guests';
  await create(list, { name: '   ' }, 400);
  await create(list, { name: 'X', email: 'bad' }, 400);
  const g = await create(list, { name: 'Guest' });
  const guest = '/guests/' + g.guests[0].id;
  await patch(second + guest, { name: 'Wrong' }, 404);
  await create(second + guest + '/invitation', future(), 404);
  await patch(second + guest + '/response', { response: 'ATTENDING' }, 404);
  await del(second + guest, 404);
  const manual = await patch(path + guest + '/response', { response: 'ATTENDING' });
  assert.equal(manual.guests[0].link, 'NONE');
  assert.equal(manual.guests[0].source, 'OWNER');
  assert.equal((await patch(path + guest + '/response', { response: null })).counts.PENDING, 1);
  await patch(path + guest, { name: 'Corrected', email: null }, 409, g.revision);
  const edited = await patch(path + guest, { name: 'Corrected', email: null });
  const issue = await create(path + guest + '/invitation', future(), 201, edited.revision);
  const task = (await create(path + '/tasks', { title: 'Task' })).tasks[0];
  await patch(second + '/tasks/' + task.id, { completed: true }, 404);
  await del(second + '/tasks/' + task.id, 404);
  await patch(path + '/status', { status: 'ARCHIVED' });
  await anon(issue.token, 'ATTENDING', 404);
  await del(path + guest, 409);
  await patch(path + '/tasks/' + task.id, { completed: true }, 409);
  await create(list, { name: 'New' }, 409);
  await patch(path + '/status', { status: 'PLANNING' });
  assert.equal((await anon(issue.token)).guest, 'Corrected');
});

test('a rotation and a public reply racing each other cannot reactivate the old secret', async () => {
  const list = (await pathFor(4)) + '/guests';
  const row = await create(list, { name: 'Concurrent' });
  const issue = list + '/' + row.guests[0].id + '/invitation';
  const first = await create(issue, future());
  const [rotated, outcome] = await Promise.all([
    create(issue, future()),
    anon(first.token, 'ATTENDING', null),
  ]);
  assert.ok([200, 404].includes(outcome.status));
  await anon(first.token, 'DECLINED', 404);
  assert.equal((await anon(rotated.token)).response, outcome.status === 200 ? 'ATTENDING' : null);
});

test('checklist validates dates and priorities, calculates completion and includes ordered ceremonies', async () => {
  const path = await pathFor(5),
    list = path + '/tasks';
  await create(path + '/events', {
    name: 'Earlier',
    startsAt: '2035-04-04T21:00+07:00',
    endsAt: '2035-04-05T01:00+07:00',
  });
  for (const bad of [
    { title: ' ' },
    { priority: 'URGENT' },
    { dueOn: '2035-02-29' },
    { remindDays: 2 },
    { completed: 'yes' },
    { weddingId: path },
  ])
    await create(list, { title: 'Entry', ...bad }, 400);
  assert.equal((await get(list)).percent, 0);
  const row = await create(list, { title: 'Flowers', priority: 'HIGH', dueOn: day(-1) });
  const item = list + '/' + row.tasks[0].id;
  await create(list, { title: 'Music', dueOn: day(4) });
  await create(list, { title: 'Other' });
  const all = await get(list);
  assert.deepEqual(
    all.tasks.map((t) => t.status),
    ['OVERDUE', 'UPCOMING', 'UNDATED'],
  );
  assert.equal(all.events[0].name, 'Earlier');
  assert.equal((await patch(item, { completed: true })).percent, 33);
  const reopened = await patch(item, { title: 'Bouquet', priority: 'LOW', completed: false });
  assert.equal(reopened.completed, 0);
  assert.equal(reopened.tasks[0].title, 'Bouquet');
  const edits = await Promise.all(
    [true, false].map((completed) => patch(item, { completed }, null, reopened.revision)),
  );
  assert.deepEqual(edits.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await del(item)).total, 2);
});

test('reminders use Phnom Penh dates, respect lead time, persist read state and clear on completion', async () => {
  const path = await pathFor(6),
    list = path + '/tasks';
  const row = await create(list, { title: 'Remind me', dueOn: day(2), remindDays: 3 });
  const item = list + '/' + row.tasks[0].id;
  await create(list, { title: 'Disabled', dueOn: day(0), remindDays: null });
  await create(list, { title: 'Later', dueOn: day(2), remindDays: 1 });
  const inbox = async () => (await get('notifications')).filter((n) => n.weddingId === rowId);
  const rowId = path.split('/')[1];
  assert.equal((await inbox()).length, 1);
  const [notice] = await inbox();
  assert.equal(notice.key, 'TASK_UPCOMING');
  await call(other, 'notifications/' + notice.id + '/read', 'POST', {}, 404);
  await call(manager, 'notifications', 'GET', undefined, 403);
  await create('notifications/' + notice.id + '/read', {}, 204);
  assert.ok((await inbox())[0].readAt);
  await patch(item, { dueOn: day(0) });
  assert.equal((await inbox())[0].key, 'TASK_TODAY');
  assert.equal((await inbox())[0].readAt, null);
  await patch(item, { dueOn: day(-1) });
  assert.equal((await inbox())[0].key, 'TASK_OVERDUE');
  await create('notifications/read', {}, 204);
  assert.ok((await inbox())[0].readAt);
  await patch(item, { completed: true });
  assert.equal((await inbox()).length, 0);
  await patch(item, { completed: false });
  assert.equal((await inbox()).length, 1);
  await patch(path + '/status', { status: 'ARCHIVED' });
  assert.equal((await inbox()).length, 0);
  await patch(path + '/status', { status: 'PLANNING' });
  await del(item);
  assert.equal((await inbox()).length, 0);
});

test('booking and cancellation notices reach staff and customers without leaking another account’s inbox', async () => {
  const row = await wedding(7, true);
  const { id } = await create(row.cancel, { reason: 'Private reason' });
  await call(admin, row.root + '/cancellations/' + id + '/decision', 'POST', {
    decision: 'REJECTED',
    note: 'Private reply',
  });
  const staff = await call(admin, 'notifications');
  const mine = await get('notifications');
  for (const key of ['ADMIN_REQUEST', 'ADMIN_CANCELLATION']) assert.ok(staff.some((n) => n.key === key));
  for (const key of ['BOOKING_VERIFYING', 'BOOKING_OFFERED', 'BOOKING_CONFIRMED', 'CANCELLATION_REJECTED'])
    assert.ok(mine.some((n) => n.key === key));
  assert.doesNotMatch(JSON.stringify(staff), /Private|Remind me|សុភា/);
  assert.deepEqual(await call(other, 'notifications'), []);
});

test('a guest waiting on the project lock cannot answer a link that expires before the lock is released', async () => {
  const { id } = await wedding(9);
  const base = 'weddings/' + id + '/guests';
  const {
    guests: [guest],
  } = await create(base, { name: 'Deadline' });
  const { token } = await create(base + '/' + guest.id + '/invitation', future());
  let response;
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM weddings WHERE id=${id}::uuid FOR UPDATE`;
    response = anon(token, 'ATTENDING', null);
    const limit = Date.now() + 3000;
    while (Date.now() < limit) {
      const [row] =
        await tx.$queryRaw`SELECT EXISTS (SELECT FROM pg_locks WHERE NOT granted AND pg_backend_pid()=ANY(pg_blocking_pids(pid))) AS blocked`;
      if (row.blocked) {
        await tx.$executeRaw`UPDATE invitations SET expires_at=clock_timestamp()-interval '1 second' WHERE guest_id=${guest.id}::uuid`;
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 15));
    }
    assert.fail('The anonymous reply did not reach the project lock');
  });
  assert.equal((await response).status, 404);
  assert.equal((await get(base)).counts.PENDING, 1);
});

test('seating is isolated, honors the last seat and releases it after a declined RSVP', async () => {
  const base = (await pathFor(23)) + '/guests';
  const otherBase = (await pathFor(24)) + '/guests';
  const [table] = (await create(base + '/tables', { name: 'Family', capacity: 1 })).tables;
  await create(base + '/tables', { name: 'family', capacity: 3 }, 409);
  await create(base + '/tables', { name: 'Friends', capacity: 0 }, 400);
  await call(other, base + '/tables', 'POST', { name: 'Other', capacity: 8 }, 404);
  const [foreign] = (await create(otherBase + '/tables', { name: 'Family', capacity: 1 })).tables;
  const people = (await create(base, { name: 'A' })).guests;
  const one = base + '/' + people[0].id;
  const seat = { tableId: table.id };
  await patch(one + '/seat', seat, 409);
  const token = (await create(one + '/invitation', future())).token;
  await anon(token, 'ATTENDING');
  await patch(one + '/seat', { tableId: foreign.id }, 404);
  const two = base + '/' + (await create(base, { name: 'B' })).guests[1].id;
  await patch(two + '/response', { response: 'ATTENDING' });
  const race = await Promise.all(
    [one, two].map((path) => call(customer, path + '/seat', 'PATCH', seat, null)),
  );
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
  const position = base + '/tables/' + table.id;
  assert.equal(table.x_pct, null);
  assert.equal(table.y_pct, null);
  await patch(position, { x_pct: 40 }, 400);
  await patch(position, { x_pct: -1, y_pct: 100 }, 400);
  await patch(position, { x_pct: 0, y_pct: 100 });
  await patch(base + '/tables/' + foreign.id, { x_pct: 30, y_pct: 50 }, 404);
  const placed = (await get(base)).tables.find((t) => t.id === table.id);
  assert.deepEqual([placed.x_pct, placed.y_pct], [0, 100]);
  await assert.rejects(db.seating_tables.update({ where: { id: table.id }, data: { y_pct: null } }), /table_position/);
  await del(base + '/tables/' + table.id, 409);
  await patch(two + '/seat', { tableId: null });
  await patch(one + '/seat', seat);
  await anon(token, 'DECLINED');
  assert.equal((await get(base)).guests[0].tableId, null);
  await del(base + '/tables/' + table.id);
});

test('one-time sharing grants checklist-only access, enforces permissions and revokes assignments', async () => {
  const base = await pathFor(25);
  const tasks = base + '/tasks',
    share = tasks + '/share';
  const join = (token, code, status = 201) => call(token, 'shared-plans', 'POST', { code }, status);
  await create(tasks, { title: 'Pick flowers', assignedTo: 'PARTNER' }, 409);
  await create(share, { canEdit: 'false' }, 400);
  const { token } = await create(share, { canEdit: false });
  assert.equal(token.length, 32);
  assert.ok(!JSON.stringify(await get(tasks)).includes(token));
  await create(share, { canEdit: true }, 409);
  await join(customer, token, 404);
  await join(admin, token, 403);
  await join(other, token);
  await join(other, token, 404);
  const shared = await call(other, 'shared-plans');
  assert.equal(shared[0].id, base.split('/')[1]);
  assert.deepEqual(Object.keys(shared[0]).sort(), ['id', 'name']);
  const data = await call(other, tasks);
  assert.equal(data.access, 'VIEW');
  assert.doesNotMatch(
    JSON.stringify(data),
    /Private note|Private schedule|Private name|token_digest|@example/,
  );
  await call(other, tasks, 'POST', { title: 'Unauthorized' }, 403);
  for (const path of [base, base + '/budget', base + '/guests'])
    await call(other, path, 'GET', undefined, 404);
  await call(other, base + '/guests', 'POST', { name: 'Hidden' }, 404);
  await call(other, share, 'PATCH', { canEdit: true }, 404);
  await patch(share, { canEdit: true });
  await call(other, tasks, 'POST', { title: 'Stale' }, 409, data.revision);
  const plan = await call(other, tasks, 'POST', { title: 'Choose flowers', assignedTo: 'PARTNER' }, 201);
  assert.equal(plan.access, 'EDIT');
  const task = plan.tasks[0];
  assert.equal(task.assignedTo, 'PARTNER');
  await call(other, tasks + '/' + task.id, 'PATCH', { completed: true });
  assert.equal((await get(tasks)).completed, 1);
  await patch(share, { canEdit: false });
  await call(other, tasks + '/' + task.id, 'DELETE', undefined, 403);
  await call(other, share, 'DELETE', undefined, 404);
  await del(share);
  assert.equal((await get(tasks)).tasks[0].assignedTo, null);
  await call(other, tasks, 'GET', undefined, 404);
  assert.deepEqual(await call(other, 'shared-plans'), []);
});
test('expired codes cannot be claimed, concurrent joins have one winner', async () => {
  const { id } = await wedding(26);
  const share = 'weddings/' + id + '/tasks/share';
  const expired = await create(share, { canEdit: false });
  await db.wedding_shares.update({ where: { wedding_id: id }, data: { expires_at: new Date(0) } });
  await call(other, 'shared-plans', 'POST', { code: expired.token }, 404);
  const invite = await create(share, { canEdit: true });
  const race = await Promise.all(
    [1, 2].map(() => call(other, 'shared-plans', 'POST', { code: invite.token }, null)),
  );
  assert.deepEqual(race.map((r) => r.status).sort(), [201, 404]);
  await del(share);
});

test('entry requires the owner, matching wedding, valid pass and attendance beyond the RSVP deadline', async () => {
  const list = (await pathFor(22)) + '/guests';
  const wrong = (await pathFor(23)) + '/guests';
  const { id } = (await create(list, { name: 'Guest' })).guests[0];
  const issue = list + '/' + id + '/invitation';
  const arrivals = list + '/arrivals';
  const { token } = await create(issue, future());
  await create(arrivals, { guestId: id, ownerId: id }, 400);
  await create(arrivals, { guestId: id }, 409);
  await anon(token, 'ATTENDING');
  const first = await call(null, 'rsvp/pass', 'POST', { token });
  const { pass } = await call(null, 'rsvp/pass', 'POST', { token });
  await create(arrivals, { pass: first.pass }, 409);
  await create(arrivals, { pass: token }, 400);
  await create(arrivals, { guestId: id, pass }, 400);
  await create(wrong + '/arrivals', { pass }, 409);
  await call(other, arrivals, 'POST', { pass }, 404);
  await call(manager, arrivals, 'POST', { pass }, 403);
  await call(null, arrivals, 'POST', { pass }, 401);
  const where = { guest_id: id };
  await db.guest_passes.update({ where, data: { issued_at: new Date(0), expires_at: new Date(1) } });
  await create(arrivals, { pass }, 409);
  const replaced = await call(null, 'rsvp/pass', 'POST', { token });
  const next = await create(issue, future());
  await create(arrivals, { pass: replaced.pass }, 409);
  const revoked = await call(null, 'rsvp/pass', 'POST', { token: next.token });
  await del(issue);
  await create(arrivals, { pass: revoked.pass }, 409);
  const last = await create(issue, future());
  const valid = await call(null, 'rsvp/pass', 'POST', { token: last.token });
  await db.invitations.update({ where, data: { expires_at: new Date(Date.now() - 1) } });
  await anon(last.token, undefined, 404);
  const saved = await create(arrivals, { pass: valid.pass }, 200);
  assert.ok(saved.guests[0].arrivedAt);
  assert.ok(!JSON.stringify(saved).includes(valid.pass));
});

test('concurrent scans record one arrival and both show the original arrival time', async () => {
  const list = (await pathFor(25)) + '/guests';
  const { id } = (await create(list, { name: 'Visal' })).guests[0];
  const { token } = await create(list + '/' + id + '/invitation', future());
  await anon(token, 'ATTENDING');
  const { pass } = await call(null, 'rsvp/pass', 'POST', { token });
  const scan = () => create(list + '/arrivals', { pass }, 200);
  const results = await Promise.all([scan(), scan()]);
  assert.deepEqual(results.map((r) => r.entry.duplicate).sort(), [false, true]);
  const arrivals = await db.guest_checkins.findMany({ where: { guest_id: id } });
  assert.equal(arrivals.length, 1);
  assert.equal(arrivals[0].method, 'QR');
  for (const result of results) {
    assert.equal(result.guests[0].arrivedAt, arrivals[0].checked_in_at.toISOString());
    assert.equal(result.entry.guestId, id);
  }
});

test('attendance corrections require the owner and a reason before changing RSVP or removing a guest', async () => {
  const list = (await pathFor(26)) + '/guests';
  const { id } = (await create(list, { name: 'Dara' })).guests[0];
  const guest = list + '/' + id;
  const { token } = await create(guest + '/invitation', future());
  await anon(token, 'ATTENDING');
  await create(list + '/arrivals', { guestId: id, checked_in_at: new Date(0) }, 400);
  const start = Date.now();
  await create(list + '/arrivals', { guestId: id }, 200);
  const manual = await db.guest_checkins.findUniqueOrThrow({ where: { guest_id: id } });
  assert.equal(manual.method, 'MANUAL');
  assert.ok(manual.checked_in_at.getTime() >= start - 5000 && manual.checked_in_at.getTime() <= Date.now() + 5000);
  await del(guest, 409);
  await patch(guest + '/response', { response: null }, 409);
  await anon(token, 'DECLINED', 409);
  const correction = guest + '/correction';
  const reason = 'Wrong guest selected';
  await call(other, correction, 'POST', { reason }, 404);
  await create(correction, { reason: ' ' }, 400);
  const corrected = await create(correction, { reason }, 200);
  assert.equal(corrected.guests[0].arrivedAt, null);
  const record = await db.audit_logs.findFirstOrThrow({ where: { action: 'arrival.corrected', entity_id: id } });
  assert.equal(record.correction_reason, reason);
  await anon(token, 'DECLINED');
  await del(guest, 200);
});

test('deleting an unchecked guest also removes the issued pass', async () => {
  const list = (await pathFor(28)) + '/guests';
  const { id } = (await create(list, { name: 'Guest' })).guests[0];
  const guest = list + '/' + id;
  const { token } = await create(guest + '/invitation', future());
  await anon(token, 'ATTENDING');
  const { pass } = await call(null, 'rsvp/pass', 'POST', { token });
  await del(guest, 200);
  assert.equal(await db.guest_passes.count({ where: { guest_id: id } }), 0);
  await create(list + '/arrivals', { pass }, 409);
});

test('wedding day template uses the preview date and cannot be applied twice', async () => {
  const path = await pathFor(29);
  await patch(path, { weddingDate: '2035-04-29' });
  const tasks = path + '/tasks';
  const { template } = await get(tasks);
  assert.equal(template.length, 4);
  const result = await create(tasks + '/template', {});
  assert.equal(result.template.length, 0);
  assert.ok(result.tasks.every((task) => task.dueOn === '2035-04-29'));
  await create(tasks + '/template', {}, 409);
  assert.equal((await get(tasks)).total, 4);
});
