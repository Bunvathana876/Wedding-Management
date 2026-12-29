import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthRequest, SessionGuard } from '../auth';
import { bool, fields, price, str, uuid } from '../catalog/input';
import { Database } from '../database';
import { calendarDate } from '../planning/input';

type Tx = Prisma.TransactionClient;
const zero = new Prisma.Decimal(0);
const sum = (values: Prisma.Decimal[]) => values.reduce((total, value) => total.plus(value), zero);
const activeServices = ['CONFIRMED', 'COMPLETED'];

function customer(req: AuthRequest) {
  if (req.account.role !== 'CUSTOMER') throw new ForbiddenException();
  return req.account.id;
}

// Money stays decimal throughout. A linked expense is still only one personal
// entry. Confirmed and fulfilled amounts never enter actual spending.
async function snapshot(tx: Tx, id: string, ownerId: string) {
  const project = await tx.wedding.findFirst({
    where: { id, ownerId },
    select: {
      name: true,
      revision: true,
      status: true,
      budgets: {
        include: {
          allocations: {
            orderBy: [{ category: 'asc' }, { id: 'asc' }],
            include: { expenses: { orderBy: [{ spent_on: 'desc' }, { id: 'asc' }] } },
          },
        },
      },
    },
  });
  if (!project) throw new NotFoundException();
  const budget = project.budgets;
  const rows = budget?.allocations ?? [];
  const entries = rows.flatMap((a) => a.expenses);
  const total = budget?.total_usd ?? zero;
  const allocated = sum(rows.map((a) => a.amount_usd));
  const spent = sum(entries.map((e) => e.amount_usd));
  const services = await tx.bookings.findMany({
    where: {
      events: { wedding_id: id },
      OR: [{ status: { in: activeServices } }, { expenses: { some: {} } }],
    },
    select: {
      id: true,
      status: true,
      agreed_usd: true,
      starts_at: true,
      events: { select: { name: true } },
      packages: {
        select: {
          package_translations: { select: { locale: true, name: true } },
          shops: { select: { shop_translations: { select: { locale: true, name: true } } } },
        },
      },
    },
    orderBy: [{ starts_at: 'asc' }, { id: 'asc' }],
  });
  const paid = new Map<string, Prisma.Decimal>();
  for (const entry of entries) {
    if (entry.booking_id)
      paid.set(entry.booking_id, (paid.get(entry.booking_id) ?? zero).plus(entry.amount_usd));
  }
  const payments = services.map((b) => {
    const paidUsd = paid.get(b.id) ?? zero;
    const balance = (b.agreed_usd ?? zero).minus(paidUsd);
    return {
      id: b.id,
      status: b.status,
      event: b.events.name,
      startsAt: b.starts_at,
      agreedUsd: b.agreed_usd?.toFixed(2),
      paidUsd: paidUsd.toFixed(2),
      dueUsd: activeServices.includes(b.status) && balance.gt(0) ? balance : zero,
      service: b.packages.package_translations,
      shop: b.packages.shops.shop_translations,
    };
  });
  const value = (status: string) =>
    sum(services.filter((b) => b.status === status).map((b) => b.agreed_usd ?? zero)).toFixed(2);
  return {
    weddingId: id,
    name: project.name,
    revision: project.revision,
    status: project.status,
    totalUsd: budget ? total.toFixed(2) : null,
    allocatedUsd: allocated.toFixed(2),
    spentUsd: spent.toFixed(2),
    depositsUsd: sum(entries.filter((e) => e.deposit).map((e) => e.amount_usd)).toFixed(2),
    outstandingUsd: sum(payments.map((p) => p.dueUsd)).toFixed(2),
    remainingUsd: total.minus(spent).toFixed(2),
    unallocatedUsd: total.minus(allocated).toFixed(2),
    overAllocated: allocated.gt(total),
    overSpent: spent.gt(total),
    confirmedUsd: value('CONFIRMED'),
    completedUsd: value('COMPLETED'),
    bookings: payments.map((p) => ({ ...p, dueUsd: p.dueUsd.toFixed(2) })),
    allocations: rows.map((a) => {
      const actual = sum(a.expenses.map((e) => e.amount_usd));
      return {
        id: a.id,
        category: a.category,
        amountUsd: a.amount_usd.toFixed(2),
        spentUsd: actual.toFixed(2),
        remainingUsd: a.amount_usd.minus(actual).toFixed(2),
        overSpent: actual.gt(a.amount_usd),
      };
    }),
    expenses: entries
      .map((e) => ({
        id: e.id,
        allocationId: e.allocation_id,
        note: e.note,
        amountUsd: e.amount_usd.toFixed(2),
        spentOn: e.spent_on.toISOString().slice(0, 10),
        bookingId: e.booking_id,
        deposit: e.deposit,
      }))
      .sort((a, b) => b.spentOn.localeCompare(a.spentOn) || a.id.localeCompare(b.id)),
  };
}

async function allocation(tx: Tx, id: string, allocationId: string) {
  const row = await tx.allocations.findFirst({ where: { id: allocationId, wedding_id: id } });
  if (!row) throw new NotFoundException();
  return row;
}
async function expense(tx: Tx, id: string, expenseId: string) {
  const row = await tx.expenses.findFirst({ where: { id: expenseId, allocations: { wedding_id: id } } });
  if (!row) throw new NotFoundException();
  return row;
}

@Controller('weddings/:id/budget')
@UseGuards(SessionGuard)
export class BudgetController {
  constructor(private db: Database) {}

  @Get()
  read(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    const owner = customer(req);
    return this.db.$transaction((tx) => snapshot(tx, id, owner), { isolationLevel: 'RepeatableRead' });
  }

  private async edit(req: AuthRequest, id: string, work: (tx: Tx) => Promise<unknown>) {
    const owner = customer(req);
    try {
      return await this.db.$transaction(async (tx) => {
        const [project] = await tx.$queryRaw<{ status: string; revision: number }[]>`
          SELECT status::text,revision FROM weddings WHERE id=${id}::uuid AND owner_id=${owner}::uuid FOR UPDATE`;
        if (!project) throw new NotFoundException();
        if (project.status !== 'PLANNING') throw new ConflictException('READ_ONLY');
        const expected = req.get('If-Match');
        if (expected !== undefined && expected !== '"' + project.revision + '"')
          throw new ConflictException('STALE_PROJECT');
        await work(tx);
        await tx.wedding.update({ where: { id }, data: { revision: { increment: 1 } } });
        return snapshot(tx, id, owner);
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
        throw new ConflictException('DUPLICATE_CATEGORY');
      throw e;
    }
  }

  @Patch()
  setTotal(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: unknown) {
    return this.edit(req, id, (tx) => {
      const total_usd = price(fields(input, ['totalUsd']).totalUsd);
      return tx.budgets.upsert({
        where: { wedding_id: id },
        create: { wedding_id: id, total_usd },
        update: { total_usd },
      });
    });
  }

  private saveAllocation(req: AuthRequest, id: string, input: unknown, allocationId?: string) {
    return this.edit(req, id, async (tx) => {
      const body = fields(input, ['category', 'amountUsd']);
      const data = { category: str(body.category, 100), amount_usd: price(body.amountUsd) };
      if (allocationId) {
        await allocation(tx, id, allocationId);
        return tx.allocations.update({ where: { id: allocationId }, data });
      }
      if (!(await tx.budgets.findUnique({ where: { wedding_id: id } })))
        throw new ConflictException('SET_BUDGET');
      return tx.allocations.create({ data: { ...data, wedding_id: id } });
    });
  }
  @Post('allocations')
  createAllocation(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: unknown) {
    return this.saveAllocation(req, id, input);
  }
  @Patch('allocations/:allocationId')
  editAllocation(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('allocationId', ParseUUIDPipe) allocationId: string,
    @Body() input: unknown,
  ) {
    return this.saveAllocation(req, id, input, allocationId);
  }
  @Delete('allocations/:allocationId')
  removeAllocation(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('allocationId', ParseUUIDPipe) allocationId: string,
  ) {
    return this.edit(req, id, async (tx) => {
      await allocation(tx, id, allocationId);
      if (await tx.expenses.count({ where: { allocation_id: allocationId } }))
        throw new ConflictException('HAS_EXPENSES');
      return tx.allocations.delete({ where: { id: allocationId } });
    });
  }

  private saveExpense(req: AuthRequest, id: string, input: unknown, expenseId?: string) {
    return this.edit(req, id, async (tx) => {
      const body = fields(input, ['allocationId', 'amountUsd', 'note', 'spentOn', 'bookingId', 'deposit']);
      const previous = expenseId ? await expense(tx, id, expenseId) : undefined;
      const allocationId = uuid(body.allocationId);
      await allocation(tx, id, allocationId);
      const amount = price(body.amountUsd);
      if (new Prisma.Decimal(amount).lte(0)) throw new BadRequestException('POSITIVE_AMOUNT');
      const bookingId =
        body.bookingId === undefined
          ? (previous?.booking_id ?? null)
          : body.bookingId === null
            ? null
            : uuid(body.bookingId);
      if (bookingId && previous?.booking_id !== bookingId) {
        const linked = await tx.$queryRaw<{ id: string }[]>`
          SELECT b.id FROM bookings b JOIN events e ON e.id=b.event_id
          WHERE b.id=${bookingId}::uuid AND e.wedding_id=${id}::uuid AND b.status IN ('CONFIRMED','COMPLETED')
          FOR SHARE OF b`;
        if (!linked.length) throw new NotFoundException('INVALID_BOOKING');
      }
      const data = {
        allocation_id: allocationId,
        booking_id: bookingId,
        deposit: body.deposit === undefined ? (previous?.deposit ?? false) : bool(body.deposit),
        note: str(body.note, 500),
        amount_usd: amount,
        spent_on: calendarDate(body.spentOn),
      };
      return expenseId
        ? tx.expenses.update({ where: { id: expenseId }, data })
        : tx.expenses.create({ data });
    });
  }
  @Post('expenses')
  createExpense(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: unknown) {
    return this.saveExpense(req, id, input);
  }
  @Patch('expenses/:expenseId')
  editExpense(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('expenseId', ParseUUIDPipe) expenseId: string,
    @Body() input: unknown,
  ) {
    return this.saveExpense(req, id, input, expenseId);
  }
  @Delete('expenses/:expenseId')
  removeExpense(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('expenseId', ParseUUIDPipe) expenseId: string,
  ) {
    return this.edit(req, id, async (tx) => {
      await expense(tx, id, expenseId);
      return tx.expenses.delete({ where: { id: expenseId } });
    });
  }
}
