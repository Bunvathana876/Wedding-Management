import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthRequest } from '../auth';
import { Database } from '../database';

export type Tx = Prisma.TransactionClient;
function owner(req: AuthRequest) {
  if (req.account.role !== 'CUSTOMER') throw new ForbiddenException();
  return req.account.id;
}
export async function clock(tx: Tx) {
  const [time] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`;
  return time.now;
}
export function view<T>(
  db: Database,
  req: AuthRequest,
  id: string,
  read: (tx: Tx, id: string) => Promise<T>,
) {
  const ownerId = owner(req);
  return db.$transaction(
    async (tx) => {
      if (!(await tx.wedding.findFirst({ where: { id, ownerId }, select: { id: true } })))
        throw new NotFoundException();
      return read(tx, id);
    },
    { isolationLevel: 'RepeatableRead' },
  );
}
export function edit<T>(db: Database, req: AuthRequest, id: string, write: (tx: Tx) => Promise<T>) {
  const ownerId = owner(req);
  return db.$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<{ revision: number; status: string }[]>`
      SELECT revision,status::text FROM weddings WHERE id=${id}::uuid AND owner_id=${ownerId}::uuid FOR UPDATE`;
    if (!row) throw new NotFoundException();
    if (row.status !== 'PLANNING') throw new ConflictException('READ_ONLY');
    const expected = req.get('If-Match');
    if (expected !== undefined && expected !== '"' + row.revision + '"')
      throw new ConflictException('STALE_PROJECT');
    await tx.wedding.update({ where: { id }, data: { revision: { increment: 1 } } });
    return write(tx);
  });
}
