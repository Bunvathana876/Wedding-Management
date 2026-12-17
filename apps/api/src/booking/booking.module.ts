import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthModule, AuthRequest, SessionGuard } from '../auth';
import { AdminGuard } from '../catalog/admin';
import { fields, str, uuid } from '../catalog/input';
import { instant } from '../planning/input';
import { Database } from '../database';
import { Bookings } from './bookings';
import { requireResource, reserve } from './availability';
import { ExpiryWorker } from './expiry';

function customer(req: AuthRequest) {
  if (req.account.role !== 'CUSTOMER') throw new ForbiddenException();
  return req.account.id;
}

function empty(body: unknown) {
  if (body !== undefined) fields(body, []);
}

@Controller('bookings')
@UseGuards(SessionGuard)
class CustomerBookings {
  constructor(private service: Bookings) {}
  @Get()
  list(@Req() req: AuthRequest) {
    return this.service.list(customer(req));
  }
  @Post()
  request(@Req() req: AuthRequest, @Body() body: unknown) {
    return this.service.request(customer(req), body);
  }
  @Post(':id/accept')
  @HttpCode(200)
  accept(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    empty(body);
    return this.service.accept(id, customer(req));
  }
  @Post(':id/cancellations')
  requestCancellation(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    return this.service.requestCancellation(id, customer(req), body);
  }
  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    empty(body);
    return this.service.cancel(id, customer(req));
  }
}

@Controller('admin/bookings')
@UseGuards(SessionGuard, AdminGuard)
class AdminBookings {
  constructor(
    private service: Bookings,
    private db: Database,
  ) {}
  @Get()
  list() {
    return this.service.list();
  }
  @Post(':id/verify')
  @HttpCode(200)
  verify(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    empty(body);
    return this.service.verify(id, req.account.id);
  }
  @Get(':id/availability')
  availability(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.availability(id);
  }
  @Post(':id/offer')
  @HttpCode(200)
  offer(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.service.offer(id, req.account.id, body);
  }
  @Post(':id/reject')
  @HttpCode(200)
  reject(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.service.reject(id, req.account.id, body);
  }
  @Post(':id/cancellations/:requestId/decision')
  @HttpCode(200)
  decideCancellation(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @Body() body: unknown,
  ) {
    return this.service.decideCancellation(id, requestId, req.account.id, body);
  }
  @Post(':id/complete')
  @HttpCode(200)
  complete(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    empty(body);
    return this.service.complete(id, req.account.id);
  }
  @Get('blocks')
  async blocks() {
    const [resources, blocks] = await this.db.$transaction([
      this.db.resources.findMany({
        where: { active: true },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          shops: { select: { shop_translations: { select: { locale: true, name: true } } } },
        },
      }),
      this.db.resource_reservations.findMany({
        where: { booking_id: null },
        orderBy: { starts_at: 'asc' },
        include: {
          resources: {
            select: {
              id: true,
              name: true,
              shops: { select: { shop_translations: { select: { locale: true, name: true } } } },
            },
          },
        },
      }),
    ]);
    return { resources, blocks };
  }
  @Post('blocks')
  block(@Req() req: AuthRequest, @Body() input: unknown) {
    const body = fields(input, ['resourceId', 'reason', 'startsAt', 'endsAt']);
    const resourceId = uuid(body.resourceId),
      reason = str(body.reason, 500);
    const slot = { starts_at: instant(body.startsAt), ends_at: instant(body.endsAt) };
    if (slot.ends_at <= slot.starts_at) throw new BadRequestException('INVALID_INTERVAL');
    return this.db.$transaction(async (tx) => {
      await requireResource(tx, resourceId);
      const row = await reserve(tx, resourceId, slot, { reason });
      await tx.audit_logs.create({
        data: { actor_id: req.account.id, entity_id: row.id, action: 'BLOCK_RESOURCE' },
      });
      return row;
    });
  }
  @Delete('blocks/:id')
  @HttpCode(204)
  async unblock(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    await this.db.$transaction(async (tx) => {
      const removed = await tx.resource_reservations.deleteMany({ where: { id, booking_id: null } });
      if (!removed.count) throw new NotFoundException();
      await tx.audit_logs.create({
        data: { actor_id: req.account.id, entity_id: id, action: 'UNBLOCK_RESOURCE' },
      });
    });
  }
}

@Module({
  imports: [AuthModule],
  controllers: [CustomerBookings, AdminBookings],
  providers: [Bookings, AdminGuard, ExpiryWorker],
})
export class BookingModule {}
