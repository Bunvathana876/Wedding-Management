// Runs only inside the defense API container on a fresh, dedicated database.
// stdout is captured by the host launcher and contains private test credentials.
import { PrismaClient } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { localCovers } from './artwork.mjs';

const origin = process.env.WEB_ORIGIN;
const dbUrl = new URL(process.env.DATABASE_URL);
if (
  origin !== 'http://localhost:3020' ||
  dbUrl.hostname !== 'db' ||
  dbUrl.pathname !== '/wedding_defense' ||
  process.env.RECOVERY_RELAY_URL ||
  process.env.RECOVERY_RELAY_SECRET
)
  throw Error('Expected the private demo stack.');
const db = new PrismaClient();
const now = Date.now();
const date = (days) => new Date(now + 7 * 3600000 + days * 86400000).toISOString().slice(0, 10);
const day = date(60);
const time = (hm, offset = 0) => date(60 + offset) + 'T' + hm + ':00+07:00';

function client() {
  let cookie = '';
  return async (path, data, method = data ? 'POST' : 'GET') => {
    const response = await fetch('http://127.0.0.1:4000/api/' + path, {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      headers: { origin, cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!response.ok) throw Error(method + ' ' + path + ' returned ' + response.status);
    if (response.headers.has('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0];
    if (response.status !== 204) return response.json();
  };
}

async function prepare() {
  if ((await db.user.count()) || (await db.shops.count()) !== 3)
    throw Error('Provisioning requires an unused defense database with the sample catalog.');
  await localCovers(db);
  const people = {},
    api = {};
  for (const [name, role] of [
    ['a', 'CUSTOMER'],
    ['b', 'CUSTOMER'],
    ['admin', 'ADMIN'],
    ['manager', 'MANAGER'],
  ]) {
    const account = {
      email: name + '@defense.example.test',
      password: randomBytes(18).toString('base64url'),
    };
    const call = client();
    await call('auth/register', account);
    if (role !== 'CUSTOMER')
      execFileSync(process.execPath, ['prisma/grant-admin.cjs', account.email, role], {
        stdio: ['ignore', 'ignore', 'inherit'],
      });
    const login = await call('auth/login', account);
    if (login.role !== role) throw Error('Demo account role mismatch.');
    people[name] = account;
    api[name] = call;
  }
  const service = await db.package_translations.findFirstOrThrow({
    where: { locale: 'en', name: 'Portrait session' },
  });
  const packageId = service.package_id;
  const projects = {};
  let expiresAt;
  for (const [who, partnerOne, partnerTwo] of [
    ['a', 'សុខា · Sokha', 'ដារ៉ា · Dara'],
    ['b', 'មាលា · Mala', 'វិសាល · Visal'],
  ]) {
    const call = api[who];
    const { id } = await call('weddings', {
      name: partnerOne + ' & ' + partnerTwo,
      partnerOne,
      partnerTwo,
      weddingDate: day,
      location: 'សៀមរាប · Siem Reap',
    });
    const root = 'weddings/' + id;
    const event = await call(root + '/events', {
      name: 'ពិធីព្រឹក · Morning ceremony',
      kind: 'CEREMONY',
      location: 'សាលាផ្កាឈូក · Lotus Hall',
      startsAt: time('09:00'),
      endsAt: time('12:00'),
    });
    await call(root + '/events', {
      name: 'ពិធីជប់លៀង · Reception',
      kind: 'RECEPTION',
      startsAt: time('18:00'),
      endsAt: time('00:30', 1),
    });
    const booking = await call('bookings', {
      eventId: event.id,
      packageId,
      startsAt: time('09:00'),
      endsAt: time('11:30'),
    });
    const review = 'admin/bookings/' + booking.id;
    await api.admin(review + '/verify', {});
    const available = await api.admin(review + '/availability');
    const team = available.find((resource) => resource.available);
    if (!team) throw Error('No eligible team in the demo catalog.');
    const offer = await api.admin(review + '/offer', {
      resourceId: team.id,
      priceUsd: '151.25',
      shopVerified: true,
    });
    expiresAt ??= offer.offerExpiresAt;
    projects[who] = { id, bookingId: booking.id };
  }
  const a = api.a;
  const root = 'weddings/' + projects.a.id;
  const budget = root + '/budget';
  await a(budget, { totalUsd: '1000' }, 'PATCH');
  await a(budget + '/allocations', { category: 'ថតរូប · Photography', amountUsd: '200' });
  const venue = 'ទីតាំង · Venue';
  const plan = await a(budget + '/allocations', { category: venue, amountUsd: '850' });
  await a(budget + '/expenses', {
    allocationId: plan.allocations.find((r) => r.category === venue).id,
    amountUsd: '100.10',
    spentOn: date(0),
    note: 'ប្រាក់កក់ទីតាំង · Venue deposit',
  });
  await a(root + '/tasks', { title: 'រៀបចំបញ្ជីភ្ញៀវ · Prepare guest list', completed: true });
  await a(root + '/tasks', {
    title: 'បញ្ជាក់ផ្កា · Confirm flowers',
    dueOn: date(1),
    remindDays: 7,
    priority: 'HIGH',
  });
  const guests = root + '/guests';
  const {
    guests: [guest],
  } = await a(guests, { name: 'សុភា · Sophea' });
  const invitation = await a(guests + '/' + guest.id + '/invitation', { expiresAt: time('18:00', -1) });
  const summary = await a(guests, { name: 'លីណា · Lina' });
  const other = summary.guests.find((r) => r.id !== guest.id);
  await a(guests + '/' + other.id + '/response', { response: 'ATTENDING' }, 'PATCH');
  await a(guests + '/design', {
    theme: 'floral', en: 'Join us for our morning ceremony.', km: 'សូមអញ្ជើញចូលរួមពិធីពេលព្រឹករបស់យើង។',
    events: [summary.events.find((event) => event.name.includes('Morning ceremony')).id],
  }, 'PATCH');
  const { tables } = await a(guests + '/tables', { name: 'គ្រួសារ · Family', capacity: 2 });
  await a(guests + '/tables/' + tables[0].id, { x_pct: 50, y_pct: 45 }, 'PATCH');
  await a(guests + '/' + other.id + '/seat', { tableId: tables[0].id }, 'PATCH');
  for (const call of Object.values(api)) await call('auth/logout', {});
  return { day, people, projects, expiresAt, invitation: invitation.token };
}

try {
  process.stdout.write(JSON.stringify(await prepare()));
} finally {
  await db.$disconnect();
}
