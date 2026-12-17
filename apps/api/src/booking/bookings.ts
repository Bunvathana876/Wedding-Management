import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { bookings, Prisma } from '@prisma/client';
import { Database } from '../database';
import { fields, price, str, uuid } from '../catalog/input';
import { instant } from '../planning/input';
import { eligible, options, overlap, reserve } from './availability';
import { expireBookings } from './expiry';

type Tx = Prisma.TransactionClient;
const names = { select: { locale: true, name: true } };
const offerHours = 48;

async function clock(tx: Tx) {
  const [row] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`;
  return row.now;
}

async function change(
  tx: Tx,
  row: bookings,
  actor: string,
  status: string,
  data: Prisma.bookingsUncheckedUpdateInput = {},
) {
  const updated = await tx.bookings.update({ where: { id: row.id }, data: { ...data, status } });
  await tx.booking_history.create({
    data: {
      actor_id: actor,
      booking_id: row.id,
      from_status: row.status,
      to_status: status,
      changed_at: await clock(tx),
    },
  });
  return updated;
}

@Injectable()
export class Bookings {
  constructor(private db: Database) {}

  async list(owner?: string) {
    await expireBookings(this.db);
    const rows = await this.db.bookings.findMany({
      where: owner ? { events: { weddings: { ownerId: owner } } } : {},
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      include: {
        events: {
          select: {
            name: true,
            location: true,
            weddings: { select: { location: true, owner: { select: { email: true } } } },
          },
        },
        packages: {
          select: {
            advertised_usd: true,
            package_translations: names,
            shops: { select: { phone: true, shop_translations: names } },
          },
        },
        package_resources: { select: { resources: { select: { name: true } } } },
        cancellation_requests: {
          select: {
            id: true,
            reason: true,
            decision: true,
            decision_note: true,
            requested_at: true,
            decided_at: true,
          },
          orderBy: [{ requested_at: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }],
        },
        booking_history: {
          select: { from_status: true, to_status: true, changed_at: true },
          orderBy: { id: 'asc' },
        },
      },
    });
    // A quote may outlive an availability check. Only return a yes/no preview
    // for offers the caller can already read. Acceptance still acquires the slot.
    const offers = rows.filter((r) => r.status === 'OFFERED').map((r) => r.id);
    const occupied = new Set<string>();
    if (offers.length) {
      const conflicts = await this.db.$queryRaw<{ id: string }[]>`
        SELECT b.id FROM bookings b
        WHERE b.id = ANY(${offers}::uuid[]) AND b.status = 'OFFERED'
          AND EXISTS (
            SELECT FROM resource_reservations r
            WHERE r.resource_id = b.resource_id
              AND tstzrange(r.starts_at, r.ends_at, '[)') && tstzrange(b.starts_at, b.ends_at, '[)')
          )`;
      for (const row of conflicts) occupied.add(row.id);
    }
    return rows.map(
      ({ events, packages, package_resources, booking_history, cancellation_requests, ...r }) => ({
        id: r.id,
        eventId: r.event_id,
        packageId: r.package_id,
        status: r.status,
        slotOccupied: r.status === 'OFFERED' ? occupied.has(r.id) : undefined,
        createdAt: r.created_at,
        startsAt: r.starts_at,
        endsAt: r.ends_at,
        agreedUsd: r.agreed_usd,
        offerExpiresAt: r.offer_expires_at,
        confirmedAt: r.confirmed_at,
        verifiedAt: r.verified_at,
        reason: r.rejection_reason,
        event: events.name,
        location: events.location ?? events.weddings.location,
        customerEmail: owner ? undefined : events.weddings.owner.email,
        service: packages.package_translations,
        shop: packages.shops.shop_translations,
        phone: packages.shops.phone,
        advertisedUsd: packages.advertised_usd,
        resource: owner ? undefined : package_resources?.resources.name,
        cancellations: cancellation_requests.map((c) => ({
          id: c.id,
          reason: c.reason,
          requestedAt: c.requested_at,
          decision: c.decision,
          note: c.decision_note,
          decidedAt: c.decided_at,
        })),
        history: booking_history.map((h) => ({ from: h.from_status, status: h.to_status, at: h.changed_at })),
      }),
    );
  }

  async request(owner: string, input: unknown) {
    const body = fields(input, ['eventId', 'packageId', 'startsAt', 'endsAt']);
    const eventId = uuid(body.eventId),
      packageId = uuid(body.packageId);
    const start = instant(body.startsAt),
      end = instant(body.endsAt);
    await expireBookings(this.db);
    try {
      return await this.db.$transaction(async (tx) => {
        // Use the same project lock as schedule edits and archival.
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT w.id FROM weddings w JOIN events e ON e.wedding_id=w.id
          WHERE w.owner_id=${owner}::uuid AND e.id=${eventId}::uuid FOR UPDATE OF w`;
        if (!locked.length) throw new NotFoundException();
        const event = await tx.events.findUnique({
          where: { id: eventId },
          include: { weddings: { select: { status: true } } },
        });
        if (!event) throw new NotFoundException();
        if (event.weddings.status !== 'PLANNING') throw new ConflictException('READ_ONLY');
        if (end <= start || start < event.starts_at || end > event.ends_at || start <= (await clock(tx)))
          throw new BadRequestException('INVALID_SLOT');
        await eligible(tx, packageId);
        return tx.bookings.create({
          data: {
            event_id: eventId,
            package_id: packageId,
            starts_at: start,
            ends_at: end,
            booking_history: { create: { actor_id: owner, to_status: 'REQUESTED' } },
          },
          select: { id: true, status: true },
        });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
        throw new ConflictException('DUPLICATE_REQUEST');
      throw error;
    }
  }

  async availability(id: string) {
    const row = await this.db.bookings.findUnique({ where: { id } });
    if (!row) throw new NotFoundException();
    return options(this.db, row.package_id, row);
  }

  private async locked<T>(
    id: string,
    owner: string | undefined,
    allowed: string[],
    work: (tx: Tx, row: bookings) => Promise<T>,
  ) {
    await expireBookings(this.db);
    return this.db.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT b.id FROM bookings b JOIN events e ON b.event_id=e.id JOIN weddings w ON e.wedding_id=w.id
        WHERE b.id=${id}::uuid ${owner ? Prisma.sql`AND w.owner_id=${owner}::uuid` : Prisma.empty}
        FOR UPDATE OF b`;
      if (!locked.length) throw new NotFoundException();
      const row = await tx.bookings.findUniqueOrThrow({ where: { id } });
      if (!allowed.includes(row.status))
        throw new ConflictException(row.status === 'EXPIRED' ? 'EXPIRED' : 'STATE_CHANGED');
      return work(tx, row);
    });
  }

  private command(
    id: string,
    owner: string | undefined,
    allowed: string[],
    work: (tx: Tx, row: bookings) => Promise<bookings>,
  ) {
    return this.locked(id, owner, allowed, async (tx, row) => {
      const next = await work(tx, row);
      return {
        id: next.id,
        status: next.status,
        agreedUsd: next.agreed_usd,
        offerExpiresAt: next.offer_expires_at,
      };
    });
  }

  verify(id: string, actor: string) {
    return this.command(id, undefined, ['REQUESTED'], (tx, row) => change(tx, row, actor, 'VERIFYING'));
  }

  reject(id: string, actor: string, body: unknown) {
    const reason = str(fields(body, ['reason']).reason, 500);
    return this.command(id, undefined, ['REQUESTED', 'VERIFYING'], (tx, row) =>
      change(tx, row, actor, 'REJECTED', { rejection_reason: reason }),
    );
  }

  offer(id: string, actor: string, input: unknown) {
    const body = fields(input, ['resourceId', 'priceUsd', 'shopVerified']);
    if (body.shopVerified !== true) throw new BadRequestException('VERIFY_SHOP');
    const resourceId = uuid(body.resourceId),
      amount = price(body.priceUsd);
    return this.command(id, undefined, ['VERIFYING'], async (tx, row) => {
      await eligible(tx, row.package_id, resourceId);
      if (await tx.resource_reservations.count({ where: { resource_id: resourceId, ...overlap(row) } }))
        throw new ConflictException('SLOT_TAKEN');
      const now = await clock(tx);
      if (now >= row.starts_at) throw new ConflictException('EXPIRED');
      return change(tx, row, actor, 'OFFERED', {
        resource_id: resourceId,
        agreed_usd: amount,
        verified_at: now,
        offer_expires_at: new Date(Math.min(row.starts_at.getTime(), now.getTime() + offerHours * 3600000)),
      });
    });
  }

  accept(id: string, owner: string) {
    return this.command(id, owner, ['OFFERED', 'CONFIRMED'], async (tx, row) => {
      if (row.status === 'CONFIRMED') return row;
      await eligible(tx, row.package_id, row.resource_id!);
      await reserve(tx, row.resource_id!, row, { bookingId: id });
      // A competing transaction could have kept us waiting beyond the deadline.
      // A late acceptance rolls back the reservation as well as the status.
      const now = await clock(tx);
      if (now >= row.offer_expires_at! || now >= row.starts_at) throw new ConflictException('EXPIRED');
      return change(tx, row, owner, 'CONFIRMED', { confirmed_at: now });
    });
  }

  cancel(id: string, owner: string) {
    return this.command(id, owner, ['REQUESTED', 'VERIFYING', 'OFFERED'], (tx, row) =>
      change(tx, row, owner, 'CANCELLED'),
    );
  }

  requestCancellation(id: string, owner: string, input: unknown) {
    const reason = str(fields(input, ['reason']).reason, 500);
    return this.locked(id, owner, ['CONFIRMED'], async (tx) => {
      if (await tx.cancellation_requests.findFirst({ where: { booking_id: id, decision: null } }))
        throw new ConflictException('CANCELLATION_PENDING');
      const request = await tx.cancellation_requests.create({
        data: {
          booking_id: id,
          reason,
          requested_by: owner,
          requested_at: await clock(tx),
        },
        select: { id: true, decision: true },
      });
      await tx.audit_logs.create({
        data: { actor_id: owner, entity_id: request.id, action: 'REQUEST_CANCELLATION' },
      });
      return request;
    });
  }

  decideCancellation(id: string, requestId: string, actor: string, input: unknown) {
    const body = fields(input, ['decision', 'note']);
    const decision = body.decision;
    if (decision !== 'APPROVED' && decision !== 'REJECTED') throw new BadRequestException('INVALID_DECISION');
    const note = decision === 'APPROVED' && body.note === undefined ? null : str(body.note, 500);
    return this.locked(id, undefined, ['CONFIRMED'], async (tx, row) => {
      // Identify the exact request so a stale tab cannot decide a later resubmission.
      const request = await tx.cancellation_requests.findFirst({ where: { id: requestId, booking_id: id } });
      if (!request) throw new NotFoundException();
      if (request.decision) throw new ConflictException('STATE_CHANGED');
      const result = await tx.cancellation_requests.update({
        where: { id: requestId },
        data: { decision, decided_at: await clock(tx), decided_by: actor, decision_note: note },
        select: { id: true, decision: true },
      });
      if (decision === 'APPROVED') {
        await tx.resource_reservations.deleteMany({ where: { booking_id: id } });
        await change(tx, row, actor, 'CANCELLED');
      }
      await tx.audit_logs.create({
        data: { actor_id: actor, entity_id: requestId, action: 'CANCELLATION_' + decision },
      });
      return result;
    });
  }

  complete(id: string, actor: string) {
    return this.command(id, undefined, ['CONFIRMED'], async (tx, row) => {
      if (await tx.cancellation_requests.findFirst({ where: { booking_id: id, decision: null } }))
        throw new ConflictException('CANCELLATION_PENDING');
      if (row.ends_at > (await clock(tx))) throw new ConflictException('NOT_FINISHED');
      return change(tx, row, actor, 'COMPLETED');
    });
  }
}
