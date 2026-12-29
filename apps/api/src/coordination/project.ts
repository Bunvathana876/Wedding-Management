import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthRequest } from '../auth';
import { Database } from '../database';

export type Tx = Prisma.TransactionClient;
export function customer(req: AuthRequest) {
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
  scope: 'owner' | 'tasks' = 'owner',
) {
  const ownerId = customer(req);
  return db.$transaction(
    async (tx) => {
      const shared = scope === 'tasks' ? [{ share: { partner_id: ownerId }, owner: { active: true } }] : [];
      if (
        !(await tx.wedding.findFirst({ where: { id, OR: [{ ownerId }, ...shared] }, select: { id: true } }))
      )
        throw new NotFoundException();
      return read(tx, id);
    },
    { isolationLevel: 'RepeatableRead' },
  );
}
export function edit<T>(
  db: Database,
  req: AuthRequest,
  id: string,
  write: (tx: Tx) => Promise<T>,
  scope: 'owner' | 'tasks' | 'revoke' = 'owner',
) {
  const userId = customer(req);
  return db.$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<{ revision: number; status: string; owner_id: string }[]>`
      SELECT revision,status::text,owner_id FROM weddings WHERE id=${id}::uuid
      AND (owner_id=${userId}::uuid OR ${scope === 'tasks'}) FOR UPDATE`;
    if (!row) throw new NotFoundException();
    // Read permissions after locking so a concurrent revocation takes effect first.
    if (row.owner_id !== userId) {
      const share = await tx.wedding_shares.findFirst({
        where: { wedding_id: id, partner_id: userId, wedding: { owner: { active: true } } },
      });
      if (!share) throw new NotFoundException();
      if (!share.can_edit) throw new ForbiddenException();
    }
    if (row.status !== 'PLANNING' && scope !== 'revoke') throw new ConflictException('READ_ONLY');
    const expected = req.get('If-Match');
    if (expected !== undefined && expected !== '"' + row.revision + '"')
      throw new ConflictException('STALE_PROJECT');
    await tx.wedding.update({ where: { id }, data: { revision: { increment: 1 } } });
    return write(tx);
  });
}
