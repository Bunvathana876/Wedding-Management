import {
  BadRequestException,
  Body,
  Controller,
  ConflictException,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthRequest, SessionGuard } from '../auth';
import { bool, fields, str } from '../catalog/input';
import { Database } from '../database';
import { calendarDate } from '../planning/input';
import { randomBytes } from 'node:crypto';
import { digest } from '../governance/recovery';
import { clock, edit, view, Tx } from './project';

async function taskInput(tx: Tx, id: string, input: unknown, create = false) {
  const b = fields(input, ['title', 'priority', 'dueOn', 'remindDays', 'completed', 'assignedTo']);
  if (!Object.keys(b).length) throw new BadRequestException();
  const assigned = b.assignedTo;
  if (assigned != null && assigned !== 'OWNER' && assigned !== 'PARTNER') throw new BadRequestException();
  if (
    assigned === 'PARTNER' &&
    !(await tx.wedding_shares.findFirst({ where: { wedding_id: id, partner_id: { not: null } } }))
  )
    throw new ConflictException('NO_PARTNER');
  const priority = b.priority;
  if (priority !== undefined && priority !== 'LOW' && priority !== 'MEDIUM' && priority !== 'HIGH')
    throw new BadRequestException('INVALID_PRIORITY');
  const remind = b.remindDays;
  if (remind != null && (typeof remind !== 'number' || ![0, 1, 3, 7, 14].includes(remind)))
    throw new BadRequestException('INVALID_REMINDER');
  return {
    assigned_to: assigned,
    title: create || b.title !== undefined ? str(b.title, 180) : undefined,
    priority,
    due_on: b.dueOn === undefined ? undefined : b.dueOn === null ? null : calendarDate(b.dueOn),
    remind_days: remind as number | null | undefined,
    completed: b.completed === undefined ? undefined : bool(b.completed),
  };
}
async function checklist(tx: Tx, id: string, user: string) {
  const { tasks, events, ownerId, share, weddingDate, ...project } = await tx.wedding.findUniqueOrThrow({
    where: { id },
    select: {
      name: true,
      weddingDate: true,
      ownerId: true,
      share: {
        select: {
          can_edit: true,
          expires_at: true,
          partner_id: true,
          partner: { select: { displayName: true } },
        },
      },
      status: true,
      revision: true,
      tasks: { orderBy: [{ due_on: 'asc' }, { title: 'asc' }, { id: 'asc' }] },
      events: {
        orderBy: [{ starts_at: 'asc' }, { id: 'asc' }],
        select: { id: true, name: true, kind: true, location: true, starts_at: true, ends_at: true },
      },
    },
  });
  const today = new Date((await clock(tx)).getTime() + 7 * 3600000).toISOString().slice(0, 10);
  const rows = tasks.map((t) => {
    const date = t.due_on?.toISOString().slice(0, 10) ?? null;
    const days = date ? (Date.parse(date) - Date.parse(today)) / 86400000 : null;
    const status = t.completed_at
      ? 'COMPLETED'
      : days === null
        ? 'UNDATED'
        : days < 0
          ? 'OVERDUE'
          : days === 0
            ? 'TODAY'
            : days <= 7
              ? 'UPCOMING'
              : 'LATER';
    return {
      id: t.id,
      title: t.title,
      assignedTo: t.assigned_to,
      priority: t.priority,
      dueOn: date,
      remindDays: t.remind_days,
      completedAt: t.completed_at,
      status,
    };
  });
  const completed = rows.filter((r) => r.completedAt).length;
  return {
    ...project,
    access: ownerId === user ? 'OWNER' : share?.can_edit ? 'EDIT' : 'VIEW',
    share: share && {
      canEdit: share.can_edit,
      expiresAt: share.expires_at,
      joined: !!share.partner_id,
      partnerName: share.partner?.displayName,
    },
    today,
    template: ownerId === user && weddingDate ? [
      'រៀបចំជំនូន · Prepare procession gifts',
      'ត្រៀមពិធីសូត្រមន្ត · Prepare for the blessing',
      'រៀបចំខ្សែស្រឡាយចងដៃ · Prepare wrist threads',
      'ពិនិត្យកន្លែងទទួលភ្ញៀវ · Check reception seating',
    ].filter((title) => !tasks.some((task) => task.title === title))
      .map((title) => ({ title, dueOn: weddingDate.toISOString().slice(0, 10) })) : [],
    tasks: rows,
    completed,
    total: rows.length,
    percent: rows.length ? Math.round((100 * completed) / rows.length) : 0,
    events: events.map(({ starts_at, ends_at, ...event }) => ({
      ...event,
      startsAt: starts_at,
      endsAt: ends_at,
    })),
  };
}
@Controller('weddings/:id/tasks')
@UseGuards(SessionGuard)
export class ChecklistController {
  constructor(private db: Database) {}
  @Get()
  read(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return view(this.db, req, id, (tx) => checklist(tx, id, req.account.id), 'tasks');
  }

  @Post('template')
  template(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: unknown) {
    fields(input, []);
    return edit(this.db, req, id, async (tx) => {
      const { template } = await checklist(tx, id, req.account.id);
      if (!template.length) throw new ConflictException('STALE_PROJECT');
      await tx.tasks.createMany({ data: template.map(({ title, dueOn }) => ({
        title, due_on: calendarDate(dueOn), wedding_id: id,
      })) });
      return checklist(tx, id, req.account.id);
    });
  }
  @Post('share')
  invite(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: unknown) {
    const can_edit = bool(fields(input, ['canEdit']).canEdit);
    return edit(this.db, req, id, async (tx) => {
      const now = await clock(tx);
      const existing = await tx.wedding_shares.findUnique({ where: { wedding_id: id } });
      if (existing && (!existing.expires_at || existing.expires_at > now))
        throw new ConflictException('SHARE_EXISTS');
      const token = randomBytes(16).toString('hex');
      const data = {
        can_edit,
        token_digest: digest(token),
        expires_at: new Date(now.getTime() + 7 * 86400000),
      };
      await tx.wedding_shares.upsert({
        where: { wedding_id: id },
        create: { wedding_id: id, ...data },
        update: data,
      });
      return { ...(await checklist(tx, id, req.account.id)), token };
    });
  }
  @Patch('share')
  permission(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: unknown) {
    const can_edit = bool(fields(input, ['canEdit']).canEdit);
    return edit(this.db, req, id, async (tx) => {
      const result = await tx.wedding_shares.updateMany({ where: { wedding_id: id }, data: { can_edit } });
      if (!result.count) throw new NotFoundException();
      return checklist(tx, id, req.account.id);
    });
  }
  @Delete('share')
  revoke(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return edit(
      this.db,
      req,
      id,
      async (tx) => {
        await tx.wedding_shares.deleteMany({ where: { wedding_id: id } });
        await tx.tasks.updateMany({
          where: { wedding_id: id, assigned_to: 'PARTNER' },
          data: { assigned_to: null },
        });
        return checklist(tx, id, req.account.id);
      },
      'revoke',
    );
  }
  @Post()
  create(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: unknown) {
    return edit(
      this.db,
      req,
      id,
      async (tx) => {
        const { completed, ...data } = await taskInput(tx, id, input, true);
        await tx.tasks.create({
          data: {
            ...data,
            title: data.title!,
            wedding_id: id,
            completed_at: completed ? await clock(tx) : null,
          },
        });
        return checklist(tx, id, req.account.id);
      },
      'tasks',
    );
  }
  @Patch(':taskId')
  update(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() input: unknown,
  ) {
    return edit(
      this.db,
      req,
      id,
      async (tx) => {
        const existing = await tx.tasks.findFirst({ where: { id: taskId, wedding_id: id } });
        if (!existing) throw new NotFoundException();
        const { completed, ...data } = await taskInput(tx, id, input);
        const updated = await tx.tasks.update({
          where: { id: taskId },
          data: {
            ...data,
            completed_at:
              completed === undefined
                ? undefined
                : completed
                  ? (existing.completed_at ?? (await clock(tx)))
                  : null,
          },
        });
        if (
          updated.completed_at ||
          updated.remind_days !== existing.remind_days ||
          updated.due_on?.getTime() !== existing.due_on?.getTime()
        )
          await tx.notifications.deleteMany({ where: { task_id: taskId } });
        return checklist(tx, id, req.account.id);
      },
      'tasks',
    );
  }
  @Delete(':taskId')
  remove(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
  ) {
    return edit(
      this.db,
      req,
      id,
      async (tx) => {
        const removed = await tx.tasks.deleteMany({ where: { id: taskId, wedding_id: id } });
        if (!removed.count) throw new NotFoundException();
        return checklist(tx, id, req.account.id);
      },
      'tasks',
    );
  }
}
