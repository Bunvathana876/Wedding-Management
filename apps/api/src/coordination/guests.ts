import { design, saveDesign } from './design';
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { AuthRequest, SessionGuard } from '../auth';
import { fields, str, uuid } from '../catalog/input';
import { Database } from '../database';
import { instant } from '../planning/input';
import { clock, edit, view, Tx } from './project';

const digest = (token: string) => createHash('sha256').update(token).digest('hex');
// Migration 002 allowed MAYBE. Keep it in storage until a definite reply arrives.
function definiteReply(value: string | null | undefined) {
  return value === 'ATTENDING' || value === 'DECLINED' ? value : null;
}
function answer(value: unknown) {
  if (value !== 'ATTENDING' && value !== 'DECLINED') throw new BadRequestException('INVALID_RESPONSE');
  return value;
}
function details(input: unknown, creating = false) {
  const body = fields(input, ['name', 'email']);
  if (!Object.keys(body).length) throw new BadRequestException();
  const email =
    body.email === undefined
      ? undefined
      : body.email === null || body.email === ''
        ? null
        : str(body.email, 254);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestException('INVALID_EMAIL');
  return { name: creating || body.name !== undefined ? str(body.name, 160) : undefined, email };
}
async function list(tx: Tx, id: string) {
  const project = await tx.wedding.findUniqueOrThrow({
    where: { id },
    select: {
      name: true,
      status: true,
      revision: true,
      weddingDate: true,
      invitationDesign: true,
      events: {
        orderBy: { starts_at: 'asc' },
        select: { id: true, name: true, starts_at: true, ends_at: true, location: true, show_on_invitation: true },
      },
      tables: { orderBy: { name: 'asc' }, select: { id: true, name: true, capacity: true, x_pct: true, y_pct: true } },
      partnerOne: true,
      partnerTwo: true,
      location: true,
    },
  });
  const rows = await tx.guests.findMany({
    where: { wedding_id: id },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    include: { invitations: true, arrival: { select: { checked_in_at: true } } },
  });
  const now = await clock(tx);
  const counts = { total: rows.length, ATTENDING: 0, DECLINED: 0, PENDING: 0 };
  const guests = rows.map(({ id, name, email, table_id, arrival, invitations: i }) => {
    const response = definiteReply(i?.response) ?? 'PENDING';
    counts[response]++;
    const link = i?.revoked_at
      ? 'REVOKED'
      : !i?.expires_at
        ? 'NONE'
        : i.expires_at <= now
          ? 'EXPIRED'
          : 'ACTIVE';
    return {
      id,
      name,
      email,
      tableId: table_id,
      arrivedAt: arrival?.checked_in_at ?? null,
      response,
      respondedAt: response === 'PENDING' ? null : (i?.responded_at ?? null),
      source: response === 'PENDING' ? null : (i?.response_source ?? null),
      link,
      expiresAt: i?.expires_at ?? null,
    };
  });
  return { ...project, invitationDesign: design(project.invitationDesign), weddingDate: project.weddingDate?.toISOString().slice(0, 10) ?? null, counts, guests };
}
async function requireAbsent(tx: Tx, guest_id: string) {
  if (await tx.guest_checkins.findUnique({ where: { guest_id } })) throw new ConflictException('ALREADY_HERE');
}

async function revokePass(tx: Tx, guest_id: string) {
  await tx.guest_passes.updateMany({
    where: { guest_id, revoked_at: null }, data: { revoked_at: await clock(tx) },
  });
}

async function guest(tx: Tx, id: string, guestId: string) {
  const row = await tx.guests.findFirst({ where: { id: guestId, wedding_id: id }, select: { id: true } });
  if (!row) throw new NotFoundException();
}

async function table(tx: Tx, id: string, tableId: string) {
  const row = await tx.seating_tables.findFirst({
    where: { id: tableId, wedding_id: id },
    select: { capacity: true, _count: { select: { guests: true } } },
  });
  if (!row) throw new NotFoundException();
  return row;
}

@Controller('weddings/:id/guests')
@UseGuards(SessionGuard)
export class GuestsController {
  constructor(private db: Database) {}
  @Post('arrivals')
  @HttpCode(200)
  arrive(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: unknown) {
    const body = fields(input, ['guestId', 'pass']);
    const qr = body.pass !== undefined;
    if (qr === (body.guestId !== undefined)) throw new BadRequestException();
    return edit(this.db, req, id, async (tx) => {
      const now = await clock(tx);
      const key = qr
        ? { pass: { token_digest: digest(str(body.pass, 48)), revoked_at: null, expires_at: { gt: now } } }
        : { id: uuid(body.guestId) };
      const person = await tx.guests.findFirst({
        where: { ...key, wedding_id: id, invitations: { response: 'ATTENDING' } },
        select: { id: true, arrival: true },
      });
      if (!person) throw new ConflictException('INVALID_ENTRY');
      if (!person.arrival) {
        await tx.guest_checkins.create({
          data: { guest_id: person.id, checked_in_by: req.account.id, method: qr ? 'QR' : 'MANUAL' },
        });
      }
      return { ...(await list(tx, id)), entry: { guestId: person.id, duplicate: !!person.arrival } };
    });
  }
  @Post(':guestId/correction')
  @HttpCode(200)
  correct(
    @Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string,
    @Param('guestId', ParseUUIDPipe) guestId: string, @Body() input: unknown,
  ) {
    const reason = str(fields(input, ['reason']).reason, 240);
    return edit(this.db, req, id, async (tx) => {
      await guest(tx, id, guestId);
      const result = await tx.guest_checkins.deleteMany({ where: { guest_id: guestId } });
      if (!result.count) throw new ConflictException('STALE_PROJECT');
      await tx.audit_logs.create({ data: {
        actor_id: req.account.id, entity_id: guestId, action: 'arrival.corrected', correction_reason: reason,
      } });
      return list(tx, id);
    });
  }
  @Patch('design')
  design(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: unknown) {
    return edit(this.db, req, id, async (tx) => {
      await saveDesign(tx, id, input);
      return list(tx, id);
    });
  }
  @Get()
  list(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return view(this.db, req, id, list);
  }
  @Post()
  create(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: unknown) {
    return edit(this.db, req, id, async (tx) => {
      const data = details(input, true);
      await tx.guests.create({ data: { ...data, name: data.name!, wedding_id: id } });
      return list(tx, id);
    });
  }
  @Post('tables')
  addTable(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: unknown) {
    return edit(this.db, req, id, async (tx) => {
      const body = fields(input, ['name', 'capacity']);
      const name = str(body.name, 60);
      const capacity = body.capacity;
      if (typeof capacity !== 'number' || !Number.isInteger(capacity) || capacity < 1 || capacity > 50)
        throw new BadRequestException();
      const inserted = await tx.seating_tables.createMany({
        data: [{ wedding_id: id, name, capacity }],
        skipDuplicates: true,
      });
      if (!inserted.count) throw new ConflictException('TABLE_EXISTS');
      return list(tx, id);
    });
  }

  @Patch('tables/:tableId')
  position(
    @Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string,
    @Param('tableId', ParseUUIDPipe) tableId: string, @Body() input: unknown,
  ) {
    const { x_pct, y_pct } = fields(input, ['x_pct', 'y_pct']);
    if (typeof x_pct !== 'number' || typeof y_pct !== 'number' ||
        !(x_pct >= 0 && x_pct <= 100 && y_pct >= 0 && y_pct <= 100)) throw new BadRequestException();
    return edit(this.db, req, id, async (tx) => {
      const result = await tx.seating_tables.updateMany({
        where: { id: tableId, wedding_id: id }, data: { x_pct, y_pct },
      });
      if (!result.count) throw new NotFoundException();
      return list(tx, id);
    });
  }

  @Delete('tables/:tableId')
  removeTable(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('tableId', ParseUUIDPipe) tableId: string,
  ) {
    return edit(this.db, req, id, async (tx) => {
      const row = await table(tx, id, tableId);
      if (row._count.guests) throw new ConflictException('TABLE_OCCUPIED');
      await tx.seating_tables.delete({ where: { id: tableId } });
      return list(tx, id);
    });
  }

  @Patch(':guestId/seat')
  seat(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('guestId', ParseUUIDPipe) guestId: string,
    @Body() input: unknown,
  ) {
    return edit(this.db, req, id, async (tx) => {
      const value = fields(input, ['tableId']).tableId;
      const tableId = value === null ? null : uuid(value);
      const person = await tx.guests.findFirst({
        where: { id: guestId, wedding_id: id },
        include: { invitations: { select: { response: true } } },
      });
      if (!person) throw new NotFoundException();
      if (tableId && person.table_id !== tableId) {
        if (person.invitations?.response !== 'ATTENDING') throw new ConflictException('NOT_ATTENDING');
        const row = await table(tx, id, tableId);
        if (row._count.guests >= row.capacity) throw new ConflictException('TABLE_FULL');
      }
      await tx.guests.update({ where: { id: guestId }, data: { table_id: tableId } });
      return list(tx, id);
    });
  }

  @Patch(':guestId')
  update(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('guestId', ParseUUIDPipe) guestId: string,
    @Body() input: unknown,
  ) {
    return edit(this.db, req, id, async (tx) => {
      await guest(tx, id, guestId);
      await tx.guests.update({ where: { id: guestId }, data: details(input) });
      return list(tx, id);
    });
  }
  @Delete(':guestId')
  remove(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('guestId', ParseUUIDPipe) guestId: string,
  ) {
    return edit(this.db, req, id, async (tx) => {
      await guest(tx, id, guestId);
      await requireAbsent(tx, guestId);
      await tx.invitations.deleteMany({ where: { guest_id: guestId } });
      await tx.guests.delete({ where: { id: guestId } });
      return list(tx, id);
    });
  }
  @Post(':guestId/invitation')
  issue(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('guestId', ParseUUIDPipe) guestId: string,
    @Body() input: unknown,
  ) {
    return edit(this.db, req, id, async (tx) => {
      await guest(tx, id, guestId);
      const expires_at = instant(fields(input, ['expiresAt']).expiresAt);
      if (expires_at <= (await clock(tx))) throw new BadRequestException('INVALID_DEADLINE');
      await revokePass(tx, guestId);
      const token = randomBytes(32).toString('hex');
      const data = { token_digest: digest(token), expires_at, revoked_at: null };
      await tx.invitations.upsert({
        where: { guest_id: guestId },
        create: { guest_id: guestId, ...data },
        update: data,
      });
      return { ...(await list(tx, id)), token };
    });
  }
  @Delete(':guestId/invitation')
  revoke(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('guestId', ParseUUIDPipe) guestId: string,
  ) {
    return edit(this.db, req, id, async (tx) => {
      await guest(tx, id, guestId);
      const result = await tx.invitations.updateMany({
        where: { guest_id: guestId, token_digest: { not: null } },
        data: { token_digest: null, revoked_at: await clock(tx) },
      });
      if (!result.count) throw new ConflictException('NO_LINK');
      await revokePass(tx, guestId);
      return list(tx, id);
    });
  }
  @Patch(':guestId/response')
  respond(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('guestId', ParseUUIDPipe) guestId: string,
    @Body() input: unknown,
  ) {
    return edit(this.db, req, id, async (tx) => {
      await guest(tx, id, guestId);
      const body = fields(input, ['response']);
      const response = body.response === null ? null : answer(body.response);
      const data = {
        response,
        responded_at: response ? await clock(tx) : null,
        response_source: response ? 'OWNER' : null,
      };
      await tx.invitations.upsert({
        where: { guest_id: guestId },
        create: { guest_id: guestId, ...data },
        update: data,
      });
      if (response !== 'ATTENDING') {
        await requireAbsent(tx, guestId);
        await revokePass(tx, guestId);
        await tx.guests.update({ where: { id: guestId }, data: { table_id: null } });
      }
      await tx.notifications.deleteMany({ where: { guest_id: guestId } });
      return list(tx, id);
    });
  }
}

// The link secret is carried in the URL fragment and sent only in POST bodies.
// Neither the guest list nor any API read returns a token or its digest.
@Controller('rsvp')
export class RsvpController {
  constructor(private db: Database) {}
  @Post('preview')
  @HttpCode(200)
  preview(@Body() input: unknown) {
    return this.access(input, 'preview');
  }
  @Post('respond')
  @HttpCode(200)
  respond(@Body() input: unknown) {
    return this.access(input, 'respond');
  }
  @Post('pass')
  @HttpCode(200)
  pass(@Body() input: unknown) {
    return this.access(input, 'pass');
  }
  private access(input: unknown, action: 'respond' | 'preview' | 'pass') {
    const write = action === 'respond';
    const body = fields(input, write ? ['token', 'response'] : ['token']);
    if (typeof body.token !== 'string' || !/^[0-9a-f]{64}$/.test(body.token)) throw new NotFoundException();
    const token_digest = digest(body.token);
    const reply = write ? answer(body.response) : null;
    return this.db.$transaction(async (tx) => {
      // Serialize with guest deletion, rotation, owner corrections and archival.
      // Re-read the digest and clock AFTER acquiring the project lock.
      const [project] = await tx.$queryRaw<{ id: string }[]>`
        SELECT w.id FROM weddings w JOIN guests g ON g.wedding_id=w.id
          JOIN invitations i ON i.guest_id=g.id JOIN users u ON u.id=w.owner_id AND u.active
        WHERE i.token_digest=${token_digest} AND w.status='PLANNING' FOR UPDATE OF w`;
      if (!project) throw new NotFoundException();
      const invite = await tx.invitations.findUnique({
        where: { token_digest },
        include: {
          guests: {
            select: {
              name: true,
              table: { select: { name: true } },
              weddings: {
                select: {
                  ownerId: true,
                  invitationDesign: true,
                  events: {
                    where: { show_on_invitation: true },
                    orderBy: { starts_at: 'asc' },
                    select: { name: true, starts_at: true, ends_at: true, location: true },
                  },
                  partnerOne: true,
                  partnerTwo: true,
                  weddingDate: true,
                  location: true,
                },
              },
            },
          },
        },
      });
      const now = await clock(tx);
      if (!invite?.expires_at || invite.revoked_at || invite.expires_at <= now) throw new NotFoundException();
      const wedding = invite.guests.weddings;
      if (action === 'pass') {
        if (invite.response !== 'ATTENDING') throw new ConflictException('NOT_ATTENDING');
        // The day after the wedding at 06:00 in Phnom Penh, including late receptions.
        const expires_at = wedding.weddingDate
          ? new Date(wedding.weddingDate.getTime() + 23 * 3600000)
          : new Date(now.getTime() + 30 * 86400000);
        if (expires_at <= now) throw new ConflictException('EVENT_ENDED');
        const pass = randomBytes(24).toString('hex');
        const data = { token_digest: digest(pass), issued_at: now, expires_at, revoked_at: null };
        await tx.guest_passes.upsert({
          where: { guest_id: invite.guest_id },
          create: { guest_id: invite.guest_id, ...data }, update: data,
        });
        return { pass, expiresAt: expires_at, table: invite.guests.table?.name ?? null };
      }
      if (reply && reply !== invite.response) {
        await tx.invitations.update({
          where: { id: invite.id },
          data: { response: reply, responded_at: now, response_source: 'GUEST' },
        });
        if (reply !== 'ATTENDING') {
          await requireAbsent(tx, invite.guest_id);
          await revokePass(tx, invite.guest_id);
          await tx.guests.update({ where: { id: invite.guest_id }, data: { table_id: null } });
        }
        const notice = {
          message_key: 'RSVP_' + reply,
          user_id: wedding.ownerId,
          read_at: null,
          created_at: now,
        };
        await tx.notifications.upsert({
          where: { guest_id: invite.guest_id },
          create: { guest_id: invite.guest_id, ...notice },
          update: notice,
        });
        await tx.wedding.update({ where: { id: project.id }, data: { revision: { increment: 1 } } });
      }
      return {
        guest: invite.guests.name,
        design: design(wedding.invitationDesign),
        program: wedding.events,
        partnerOne: wedding.partnerOne,
        partnerTwo: wedding.partnerTwo,
        weddingDate: wedding.weddingDate?.toISOString().slice(0, 10) ?? null,
        location: wedding.location,
        expiresAt: invite.expires_at,
        response: reply ?? definiteReply(invite.response),
      };
    });
  }
}
