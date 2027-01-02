import assert from 'node:assert/strict';
import { bookingFixtures } from './booking-fixtures.mjs';

export function sprint5Fixtures() {
  const fixture = bookingFixtures();
  const { db, session, users, catalog, event } = fixture;
  const base = process.env.TEST_API_URL || 'http://127.0.0.1:4000/api/';
  let admin, customer, other, manager, service;
  async function setup() {
    customer = await session('CUSTOMER');
    admin = await session('ADMIN');
    other = await session('CUSTOMER');
    manager = await session('MANAGER');
    service = await catalog();
    return { customer, admin, other, manager, ...service };
  }
  async function call(token, path, method = 'GET', data, status = 200, revision) {
    const headers = { origin: process.env.WEB_ORIGIN };
    if (token) headers.cookie = 'wm_session=' + token;
    if (data) headers['Content-Type'] = 'application/json';
    if (revision !== undefined) headers['If-Match'] = '"' + revision + '"';
    const response = await fetch(new URL(path, base), { method, headers, body: JSON.stringify(data) });
    const result = response.status === 204 ? undefined : await response.json();
    if (status === null) return { status: response.status, result };
    assert.equal(
      response.status,
      status,
      method + ' ' + path + ' ' + (JSON.stringify(result) ?? '').slice(0, 280),
    );
    return result;
  }
  async function wedding(day, confirmed = false, priceUsd = '151.25') {
    const interval = await event(users[0], day);
    const { wedding_id: id } = await db.events.findUniqueOrThrow({ where: { id: interval.eventId } });
    const budget = 'weddings/' + id + '/budget';
    if (!confirmed) return { id, budget, interval };
    const { id: bookingId } = await call(
      customer,
      'bookings',
      'POST',
      { packageId: service.packageId, ...interval },
      201,
    );
    const root = 'admin/bookings/' + bookingId;
    await call(admin, root + '/verify', 'POST', {});
    await call(admin, root + '/offer', 'POST', {
      resourceId: service.resourceId,
      priceUsd,
      shopVerified: true,
    });
    await call(customer, 'bookings/' + bookingId + '/accept', 'POST', {});
    return { id, budget, interval, bookingId, root, cancel: 'bookings/' + bookingId + '/cancellations' };
  }
  return { ...fixture, setup, call, wedding };
}
