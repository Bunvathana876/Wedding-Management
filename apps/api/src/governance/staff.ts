import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { SessionGuard, AuthRequest } from '../auth';
import { bool, fields, str, uuid } from '../catalog/input';
import { calendarDate } from '../planning/input';
import { Database } from '../database';

function staff(req: AuthRequest, manager = false) {
  if (req.account.role !== 'ADMIN' && !(manager && req.account.role === 'MANAGER'))
    throw new ForbiddenException();
}
function pagination(q: Record<string, unknown>) {
  const raw = q.page ?? '1';
  if (typeof raw !== 'string' || !/^([1-9]\d{0,5})$/.test(raw)) throw new BadRequestException();
  const page = Number(raw);
  return { page, take: 20, skip: (page - 1) * 20 };
}
function range(q: Record<string, unknown>) {
  const today = Date.now() + 7 * 3600000;
  const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const from = calendarDate(q.from === undefined ? day(today - 29 * 86400000) : q.from);
  const to = calendarDate(q.to === undefined ? day(today) : q.to);
  const length = to.getTime() - from.getTime();
  if (length < 0 || length >= 366 * 86400000) throw new BadRequestException('INVALID_RANGE');
  return {
    from: day(+from),
    to: day(+to),
    gte: new Date(+from - 7 * 3600000),
    lt: new Date(+to + 17 * 3600000),
  };
}
type Rank = { en: string; km: string; requests: number };
type Trend = { date: string; requests: number; converted: number; cancelled: number };
type Counts = {
  requests: number;
  converted: number;
  cancelled: number;
  completed: number;
  agreedUsd: string;
};

@Controller()
@UseGuards(SessionGuard)
export class GovernanceController {
  constructor(private db: Database) {}
  @Get('reports/overview')
  async report(@Req() req: AuthRequest, @Query() raw: unknown) {
    staff(req, true);
    const { from, to, gte, lt } = range(fields(raw, ['from', 'to']));
    const period = Prisma.sql`b.created_at>=${gte} AND b.created_at<${lt}`;
    const accepted = Prisma.sql`(b.confirmed_at IS NOT NULL OR b.status IN ('CONFIRMED','COMPLETED'))`;
    return this.db.$transaction(
      async (tx) => {
        const [totals] = await tx.$queryRaw<Counts[]>`
      SELECT count(*)::int requests,
       (count(*) FILTER (WHERE ${accepted}))::int converted,
       (count(*) FILTER (WHERE b.status='CANCELLED'))::int cancelled,
       (count(*) FILTER (WHERE b.status='COMPLETED'))::int completed,
       coalesce(sum(b.agreed_usd) FILTER (WHERE b.status IN ('CONFIRMED','COMPLETED')),0)::numeric(24,2)::text AS "agreedUsd"
      FROM bookings b WHERE ${period}`;
        const trend = await tx.$queryRaw<Trend[]>`
      SELECT to_char(b.created_at AT TIME ZONE 'Asia/Phnom_Penh','YYYY-MM-DD') AS date,
        count(*)::int requests,(count(*) FILTER (WHERE ${accepted}))::int converted,
        (count(*) FILTER (WHERE b.status='CANCELLED'))::int cancelled
      FROM bookings b WHERE ${period} GROUP BY 1 ORDER BY 1`;
        const shops = await tx.$queryRaw<Rank[]>`
      SELECT coalesce(en.name,km.name,'—') en,coalesce(km.name,en.name,'—') km,count(*)::int requests
      FROM bookings b JOIN packages p ON p.id=b.package_id
      LEFT JOIN shop_translations en ON en.shop_id=p.shop_id AND en.locale='en'
      LEFT JOIN shop_translations km ON km.shop_id=p.shop_id AND km.locale='km'
      WHERE ${period} GROUP BY p.shop_id,en.name,km.name ORDER BY requests DESC, en.name,p.shop_id LIMIT 10`;
        const services = await tx.$queryRaw<Rank[]>`
      SELECT coalesce(en.name,km.name,'—') en,coalesce(km.name,en.name,'—') km,count(*)::int requests
      FROM bookings b
      LEFT JOIN package_translations en ON en.package_id=b.package_id AND en.locale='en'
      LEFT JOIN package_translations km ON km.package_id=b.package_id AND km.locale='km'
      WHERE ${period} AND ${accepted}
      GROUP BY b.package_id,en.name,km.name ORDER BY requests DESC,en.name,b.package_id LIMIT 10`;
        const categories = await tx.$queryRaw<Rank[]>`
      SELECT c.name_en en,c.name_km km,count(*)::int requests FROM bookings b
      JOIN packages p ON p.id=b.package_id JOIN shop_categories sc ON sc.shop_id=p.shop_id
      JOIN categories c ON c.id=sc.category_id
      WHERE ${period} GROUP BY c.id ORDER BY requests DESC,c.name_en,c.id LIMIT 10`;
        const rate = (n: number) => (totals.requests ? Math.round((n * 1000) / totals.requests) / 10 : 0);
        const workload =
          req.account.role === 'ADMIN'
            ? {
                pendingBookings: await tx.bookings.count({
                  where: { status: { in: ['REQUESTED', 'VERIFYING'] }, starts_at: { gt: new Date() } },
                }),
                pendingCancellations: await tx.cancellation_requests.count({ where: { decision: null } }),
              }
            : undefined;
        return {
          from,
          to,
          totals: {
            ...totals,
            conversionRate: rate(totals.converted),
            cancellationRate: rate(totals.cancelled),
          },
          trend,
          shops,
          services,
          categories,
          workload,
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
  @Get('admin/customers')
  async customers(@Req() req: AuthRequest, @Query() raw: unknown) {
    staff(req);
    const q = fields(raw, ['q', 'page', 'status']);
    const { page, take, skip } = pagination(q);
    if (q.status !== undefined && q.status !== 'active' && q.status !== 'suspended')
      throw new BadRequestException();
    const value = q.q === undefined ? '' : str(q.q, 254).replace(/[\\%_]/g, '\\$&');
    const filter = { contains: value, mode: 'insensitive' as const };
    const where: Prisma.UserWhereInput = {
      role: 'CUSTOMER',
      active: q.status === undefined ? undefined : q.status === 'active',
      OR: [{ email: filter }, { displayName: filter }],
    };
    const [total, items] = await this.db.$transaction(
      [
        this.db.user.count({ where }),
        this.db.user.findMany({
          where,
          orderBy: { email: 'asc' },
          skip,
          take,
          select: { id: true, email: true, displayName: true, preferredLocale: true, active: true },
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return { items, page, total };
  }
  @Patch('admin/customers/:id')
  async activate(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    staff(req);
    const active = bool(fields(body, ['active']).active);
    return this.db.$transaction(async (tx) => {
      const [user] = await tx.$queryRaw<
        { active: boolean }[]
      >`SELECT active FROM users WHERE id=${id}::uuid AND role='CUSTOMER' FOR UPDATE`;
      if (!user) throw new NotFoundException();
      if (user.active !== active) {
        await tx.user.update({ where: { id }, data: { active } });
        await tx.session.deleteMany({ where: { userId: id } });
        await tx.password_reset_tokens.deleteMany({ where: { user_id: id } });
        await tx.audit_logs.create({
          data: {
            entity_id: id,
            actor_id: req.account.id,
            action: active ? 'account.activated' : 'account.suspended',
          },
        });
      }
      return { id, active };
    });
  }
  @Get('admin/audit')
  async audit(@Req() req: AuthRequest, @Query() raw: unknown) {
    staff(req);
    const q = fields(raw, ['page', 'action', 'id', 'from', 'to']);
    const { page, take, skip } = pagination(q);
    const { from, to, gte, lt } = range(q);
    const id = q.id === undefined ? undefined : uuid(q.id);
    const action = q.action === undefined ? undefined : str(q.action, 90);
    if (action && !/^[a-zA-Z0-9_.]+$/.test(action)) throw new BadRequestException();
    const where: Prisma.audit_logsWhereInput = {
      occurred_at: { gte, lt },
      action,
      OR: id ? [{ entity_id: id }, { actor_id: id }] : undefined,
    };
    const [total, rows] = await this.db.$transaction(
      [
        this.db.audit_logs.count({ where }),
        this.db.audit_logs.findMany({
          where,
          skip,
          take,
          orderBy: [{ occurred_at: 'desc' }, { id: 'desc' }],
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return {
      from,
      to,
      page,
      total,
      items: rows.map((r) => ({
        id: String(r.id),
        action: r.action,
        actorId: r.actor_id,
        entityId: r.entity_id,
        occurredAt: r.occurred_at,
      })),
    };
  }
}
