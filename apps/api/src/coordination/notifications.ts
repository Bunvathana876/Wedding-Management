import {
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthRequest, SessionGuard } from '../auth';
import { Database } from '../database';
import { Tx } from './project';

function scope(req: AuthRequest): Prisma.notificationsWhereInput {
  const { id, role } = req.account;
  if (role === 'ADMIN') return { user_id: id, message_key: { in: ['ADMIN_REQUEST', 'ADMIN_CANCELLATION'] } };
  if (role !== 'CUSTOMER') throw new ForbiddenException();
  return {
    user_id: id,
    OR: [
      { tasks: { weddings: { ownerId: id, status: 'PLANNING' }, completed_at: null } },
      { guests: { weddings: { ownerId: id } } },
      {
        bookings: { events: { weddings: { ownerId: id } } },
        NOT: { message_key: { in: ['ADMIN_REQUEST', 'ADMIN_CANCELLATION'] } },
      },
    ],
  };
}

// Materialize only the signed-in owner's reminders. A read reminder stays
// read across polling until its calendar phase changes in Phnom Penh.
async function refresh(tx: Tx, user: string) {
  await tx.$executeRaw`
    WITH calendar AS (SELECT (statement_timestamp() AT TIME ZONE 'Asia/Phnom_Penh')::date AS today),
    due AS (
      SELECT t.id, CASE WHEN t.due_on<today THEN 'TASK_OVERDUE'
        WHEN t.due_on=today THEN 'TASK_TODAY' ELSE 'TASK_UPCOMING' END AS phase
      FROM tasks t JOIN weddings w ON w.id=t.wedding_id CROSS JOIN calendar
      WHERE w.owner_id=${user}::uuid AND w.status='PLANNING' AND t.completed_at IS NULL
        AND t.due_on<=today+t.remind_days
      ORDER BY t.id FOR SHARE OF t
    )
    INSERT INTO notifications(user_id,task_id,message_key)
      SELECT ${user}::uuid,id,phase FROM due
    ON CONFLICT(task_id) DO UPDATE SET message_key=excluded.message_key,
      read_at=NULL,created_at=clock_timestamp()
    WHERE notifications.message_key<>excluded.message_key`;
}

@UseGuards(SessionGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private db: Database) {}
  @Get()
  async inbox(@Req() req: AuthRequest) {
    const where = scope(req);
    return this.db.$transaction(async (tx) => {
      if (req.account.role === 'CUSTOMER') await refresh(tx, req.account.id);
      const rows = await tx.notifications.findMany({
        where,
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        select: {
          id: true,
          message_key: true,
          read_at: true,
          created_at: true,
          tasks: { select: { title: true, due_on: true, wedding_id: true } },
          guests: { select: { name: true, wedding_id: true } },
          bookings: {
            select: {
              events: { select: { name: true } },
              packages: { select: { package_translations: { select: { locale: true, name: true } } } },
            },
          },
        },
      });
      return rows.map((n) => ({
        id: n.id,
        key: n.message_key,
        createdAt: n.created_at,
        readAt: n.read_at,
        weddingId: n.tasks?.wedding_id ?? n.guests?.wedding_id,
        label: n.tasks?.title ?? n.guests?.name ?? n.bookings?.events.name,
        dueOn: n.tasks?.due_on?.toISOString().slice(0, 10),
        service: n.bookings?.packages.package_translations,
      }));
    });
  }
  @Post(':id/read')
  @HttpCode(204)
  async mark(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    const where = { ...scope(req), id };
    const result = await this.db.notifications.updateMany({
      where: { ...where, read_at: null },
      data: { read_at: new Date() },
    });
    if (!result.count && !(await this.db.notifications.findFirst({ where, select: { id: true } })))
      throw new NotFoundException();
  }
  @Post('read')
  @HttpCode(204)
  async markAll(@Req() req: AuthRequest) {
    await this.db.notifications.updateMany({
      where: { ...scope(req), read_at: null },
      data: { read_at: new Date() },
    });
  }
}
