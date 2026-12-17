import {
  BadRequestException,
  Body,
  Controller,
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
import { clock, edit, view, Tx } from './project';

function taskInput(input: unknown, create = false) {
  const b = fields(input, ['title', 'priority', 'dueOn', 'remindDays', 'completed']);
  if (!Object.keys(b).length) throw new BadRequestException();
  const priority = b.priority;
  if (priority !== undefined && priority !== 'LOW' && priority !== 'MEDIUM' && priority !== 'HIGH')
    throw new BadRequestException('INVALID_PRIORITY');
  const remind = b.remindDays;
  if (remind != null && (typeof remind !== 'number' || ![0, 1, 3, 7, 14].includes(remind)))
    throw new BadRequestException('INVALID_REMINDER');
  return {
    title: create || b.title !== undefined ? str(b.title, 180) : undefined,
    priority,
    due_on: b.dueOn === undefined ? undefined : b.dueOn === null ? null : calendarDate(b.dueOn),
    remind_days: remind as number | null | undefined,
    completed: b.completed === undefined ? undefined : bool(b.completed),
  };
}
async function checklist(tx: Tx, id: string) {
  const { tasks, events, ...project } = await tx.wedding.findUniqueOrThrow({
    where: { id },
    select: {
      name: true,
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
    today,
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
    return view(this.db, req, id, checklist);
  }
  @Post()
  create(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: unknown) {
    return edit(this.db, req, id, async (tx) => {
      const { completed, ...data } = taskInput(input, true);
      await tx.tasks.create({
        data: {
          ...data,
          title: data.title!,
          wedding_id: id,
          completed_at: completed ? await clock(tx) : null,
        },
      });
      return checklist(tx, id);
    });
  }
  @Patch(':taskId')
  update(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() input: unknown,
  ) {
    return edit(this.db, req, id, async (tx) => {
      const existing = await tx.tasks.findFirst({ where: { id: taskId, wedding_id: id } });
      if (!existing) throw new NotFoundException();
      const { completed, ...data } = taskInput(input);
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
      return checklist(tx, id);
    });
  }
  @Delete(':taskId')
  remove(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
  ) {
    return edit(this.db, req, id, async (tx) => {
      const removed = await tx.tasks.deleteMany({ where: { id: taskId, wedding_id: id } });
      if (!removed.count) throw new NotFoundException();
      return checklist(tx, id);
    });
  }
}
