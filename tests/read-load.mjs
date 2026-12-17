// Local, synthetic study only. Never aim this at a deployed service.
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { sprint5Fixtures } from './sprint5-fixtures.mjs';
const base = new URL(process.env.TEST_API_URL || 'http://127.0.0.1:4000/api/');
assert.ok(['127.0.0.1', 'localhost'].includes(base.hostname) && base.pathname === '/api/');
assert.equal(
  process.env.CONFIRM_TEST_DATABASE,
  'yes',
  'Use a dedicated migrated test database and set CONFIRM_TEST_DATABASE=yes',
);
const { cleanup, session, db, setup, wedding, users } = sprint5Fixtures();
const samples = [];
function stats(rows) {
  const times = rows.map((r) => r.ms).sort((a, b) => a - b);
  const p = (n) => Math.ceil(times[Math.ceil(times.length * n) - 1]);
  return {
    reads: times.length,
    p50ms: p(0.5),
    p95ms: p(0.95),
    maxMs: p(1),
    within2s: times.filter((t) => t <= 2000).length,
  };
}
try {
  const first = await setup();
  const clients = [first.customer, first.other, first.admin, first.manager];
  for (let i = 0; i < 6; i++) clients.push(await session(i === 5 ? 'MANAGER' : 'CUSTOMER'));
  for (let d = 1; d <= 20; d++) await wedding(d, true);
  for (const ownerId of [users[2], ...users.slice(4, 9)]) {
    await db.wedding.create({
      data: {
        ownerId,
        name: 'Study project',
        tasks: { create: [{ title: 'Flowers' }, { title: 'Venue' }] },
        guests: { create: { name: 'Guest' } },
      },
    });
  }
  console.log(
    'Database before reads',
    Object.fromEntries(
      await Promise.all(
        ['user', 'wedding', 'shops', 'packages', 'bookings', 'tasks', 'guests'].map(async (table) => [
          table,
          await db[table].count(),
        ]),
      ),
    ),
  );
  const groups = clients.map((token, i) => ({
    token,
    paths: [
      'catalog/shops',
      'catalog/packages',
      'auth/me',
      ...([2, 3, 9].includes(i) ? ['reports/overview', 'reports/weddings/count'] : ['weddings', 'bookings']),
    ],
  }));
  async function read(client, path, record) {
    const start = performance.now();
    const res = await fetch(new URL(path, base), {
      headers: { cookie: 'wm_session=' + client.token },
      signal: AbortSignal.timeout(10000),
    });
    assert.equal(res.status, 200, path);
    await res.json();
    if (record) samples.push({ path, ms: performance.now() - start });
  }
  // One warm-up per route and client followed by ten simultaneous sequential clients.
  await Promise.all(
    groups.map(async (c) => {
      for (const path of c.paths) await read(c, path, false);
    }),
  );
  await Promise.all(
    groups.map(async (c, i) => {
      for (let j = 0; j < 30; j++) await read(c, c.paths[(j + i) % 5], true);
    }),
  );
  const total = stats(samples);
  console.log('All', total);
  for (const path of new Set(samples.map((r) => r.path)))
    console.log(path, stats(samples.filter((r) => r.path === path)));
  assert.equal(samples.length, 300);
  assert.ok(total.p95ms <= 2000, 'The local p95 exceeded the academic goal.');
} finally {
  await cleanup();
}
