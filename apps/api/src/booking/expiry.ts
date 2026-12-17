import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Database } from '../database';

// One statement owns both the state change and its history. Multiple workers
// can sweep concurrently without recording an expiry twice.
export function expireBookings(db: Prisma.TransactionClient) {
  return db.$executeRaw`
    WITH due AS (
      SELECT id, status FROM bookings
      WHERE (status='OFFERED' AND offer_expires_at <= statement_timestamp())
        OR (status IN ('REQUESTED','VERIFYING','OFFERED') AND starts_at <= statement_timestamp())
      ORDER BY id FOR UPDATE
    ), expired AS (
      UPDATE bookings b SET status='EXPIRED' FROM due WHERE b.id=due.id
      RETURNING b.id, due.status
    )
    INSERT INTO booking_history(booking_id,from_status,to_status,changed_at)
      SELECT id,status,'EXPIRED',clock_timestamp() FROM expired`;
}

@Injectable()
export class ExpiryWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  constructor(private db: Database) {}
  onModuleInit() {
    this.timer = setInterval(() => {
      expireBookings(this.db).catch(() => Logger.error('Booking expiry sweep failed', 'ExpiryWorker'));
    }, 60000);
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }
}
