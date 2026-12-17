import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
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
import { Prisma, Wedding } from '@prisma/client';
import { AuthRequest, SessionGuard } from '../auth';
import { expireBookings } from '../booking/expiry';
import { Database } from '../database';
import { eventInput, projectInput, projectStatus } from './input';

const customer = (req: AuthRequest) => {
  if (req.account.role !== 'CUSTOMER') throw new ForbiddenException();
  return req.account.id;
};
const openStatuses = ['REQUESTED', 'VERIFYING', 'OFFERED', 'CONFIRMED'];
const eventInclude = { bookings: { select: { status: true } } } as const;
const schedule = {
  include: eventInclude,
  orderBy: [{ starts_at: 'asc' }, { id: 'asc' }],
} satisfies Prisma.eventsFindManyArgs;
type ScheduledEvent = Prisma.eventsGetPayload<{ include: typeof eventInclude }>;
function eventView(row: ScheduledEvent) {
  const { wedding_id, starts_at, ends_at, bookings, ...details } = row;
  return {
    ...details,
    weddingId: wedding_id,
    startsAt: starts_at,
    endsAt: ends_at,
    hasBookings: bookings.length > 0,
    scheduleLocked: bookings.some((b) => openStatuses.includes(b.status) || b.status === 'COMPLETED'),
  };
}
function projectView(row: Wedding) {
  return { ...row, weddingDate: row.weddingDate?.toISOString().slice(0, 10) ?? null };
}

@UseGuards(SessionGuard)
@Controller('weddings')
export class WeddingsController {
  constructor(private db: Database) {}

  @Get()
  async list(@Req() req: AuthRequest) {
    const rows = await this.db.wedding.findMany({
      where: { ownerId: customer(req) },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      include: { _count: { select: { events: true, tasks:true,guests:true } },tasks:{where:{completed_at:{not:null}},select:{id:true}} },
    });
    return rows.map(({ _count,tasks, ...row }) => ({ ...projectView(row), eventCount: _count.events, taskCount:_count.tasks, completedTasks:tasks.length, guestCount:_count.guests }));
  }

  @Post()
  async create(@Req() req: AuthRequest, @Body() body: unknown) {
    const ownerId = customer(req);
    const data = projectInput(body, true);
    const row = await this.db.wedding.create({ data: { ...data, name: data.name!, ownerId } });
    return projectView(row);
  }

  private async owned(req: AuthRequest, id: string) {
    await expireBookings(this.db);
    const project = await this.db.wedding.findFirst({
      where: { id, ownerId: customer(req) },
      include: { events: schedule },
    });
    if (!project) throw new NotFoundException();
    return { ...projectView(project), events: project.events.map(eventView) };
  }

  @Get(':id')
  read(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.owned(req, id);
  }

  @Get(':id/events')
  async events(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return (await this.owned(req, id)).events;
  }

  @Get(':id/events/:eventId')
  async event(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('eventId', ParseUUIDPipe) eventId: string,
  ) {
    await expireBookings(this.db);
    const row = await this.db.events.findFirst({
      where: { id: eventId, wedding_id: id, weddings: { ownerId: customer(req) } },
      include: eventInclude,
    });
    if (!row) throw new NotFoundException();
    return eventView(row);
  }

  // Lock the aggregate before checking its state. An archival and a schedule
  // change for the same project must observe each other in a consistent order.
  private async change<T>(
    req: AuthRequest,
    id: string,
    work: (tx: Prisma.TransactionClient, row: Wedding) => Promise<T>,
    lifecycle = false,
  ) {
    const owner = customer(req);
    await expireBookings(this.db);
    return this.db.$transaction(async (tx) => {
      const rows =
        (await tx.$queryRaw`SELECT id FROM weddings WHERE id=${id}::uuid AND owner_id=${owner}::uuid FOR UPDATE`) as {
          id: string;
        }[];
      if (!rows.length) throw new NotFoundException();
      const project = await tx.wedding.findUniqueOrThrow({ where: { id } });
      const expected = req.get('If-Match');
      if (expected !== undefined && expected !== '"' + project.revision + '"')
        throw new ConflictException('STALE_PROJECT');
      if (!lifecycle && project.status !== 'PLANNING') throw new ConflictException('READ_ONLY');
      await tx.wedding.update({ where: { id }, data: { revision: { increment: 1 } } });
      return work(tx, project);
    });
  }

  @Patch(':id')
  update(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.change(req, id, async (tx, project) => {
      const data = projectInput(body);
      const dateChanged =
        data.weddingDate !== undefined && project.weddingDate?.getTime() !== data.weddingDate?.getTime();
      const moved = data.location !== undefined && project.location !== data.location;
      if (dateChanged || moved) await this.checkOpenBookings(tx, id);
      return projectView(await tx.wedding.update({ where: { id }, data }));
    });
  }

  private async checkOpenBookings(tx: Prisma.TransactionClient, id: string) {
    const count = await tx.bookings.count({
      where: { events: { wedding_id: id }, status: { in: openStatuses } },
    });
    if (count) throw new ConflictException('OPEN_BOOKINGS');
  }

  @Patch(':id/status')
  status(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.change(
      req,
      id,
      async (tx, project) => {
        const status = projectStatus(body);
        if (project.status === 'ARCHIVED' && status === 'COMPLETED') throw new ConflictException('READ_ONLY');
        if (status !== 'PLANNING') await this.checkOpenBookings(tx, id);
        return projectView(await tx.wedding.update({ where: { id }, data: { status } }));
      },
      true,
    );
  }

  @Post(':id/events')
  createEvent(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.change(req, id, async (tx) => {
      const data = eventInput(body, true);
      const { name, starts_at, ends_at } = data;
      if (!name || !starts_at || !ends_at || ends_at <= starts_at)
        throw new BadRequestException('INVALID_INTERVAL');
      return eventView(
        await tx.events.create({
          data: { ...data, wedding_id: id, name, starts_at, ends_at },
          include: eventInclude,
        }),
      );
    });
  }

  private async lockEvent(tx: Prisma.TransactionClient, id: string, eventId: string) {
    const rows =
      (await tx.$queryRaw`SELECT id FROM events WHERE id=${eventId}::uuid AND wedding_id=${id}::uuid FOR UPDATE`) as {
        id: string;
      }[];
    if (!rows.length) throw new NotFoundException();
    return tx.events.findUniqueOrThrow({ where: { id: eventId }, include: eventInclude });
  }

  @Patch(':id/events/:eventId')
  editEvent(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Body() body: unknown,
  ) {
    return this.change(req, id, async (tx) => {
      const row = await this.lockEvent(tx, id, eventId);
      const data = eventInput(body);
      const start = data.starts_at ?? row.starts_at;
      const end = data.ends_at ?? row.ends_at;
      if (end <= start) throw new BadRequestException('INVALID_INTERVAL');
      const changed =
        start.getTime() !== row.starts_at.getTime() ||
        end.getTime() !== row.ends_at.getTime() ||
        (data.location !== undefined && data.location !== row.location) ||
        (data.kind !== undefined && data.kind !== row.kind);
      if (changed && eventView(row).scheduleLocked) throw new ConflictException('BOOKED_EVENT');
      return eventView(await tx.events.update({ where: { id: eventId }, data, include: eventInclude }));
    });
  }

  @Delete(':id/events/:eventId')
  @HttpCode(204)
  removeEvent(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('eventId', ParseUUIDPipe) eventId: string,
  ) {
    return this.change(req, id, async (tx) => {
      const row = await this.lockEvent(tx, id, eventId);
      if (row.bookings.length) throw new ConflictException('BOOKED_EVENT');
      await tx.events.delete({ where: { id: eventId } });
    });
  }
}
