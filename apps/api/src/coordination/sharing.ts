import { Body, Controller, Get, NotFoundException, Post, Req, UseGuards } from '@nestjs/common';
import { AuthRequest, SessionGuard } from '../auth';
import { Database } from '../database';
import { fields, str } from '../catalog/input';
import { digest } from '../governance/recovery';
import { clock, customer } from './project';

@Controller('shared-plans')
@UseGuards(SessionGuard)
export class SharedPlansController {
  constructor(private db: Database) {}

  @Get()
  list(@Req() req: AuthRequest) {
    return this.db.wedding.findMany({
      where: { share: { partner_id: customer(req) }, owner: { active: true } },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  @Post()
  join(@Req() req: AuthRequest, @Body() input: unknown) {
    const partner_id = customer(req);
    const token_digest = digest(str(fields(input, ['code']).code, 32));
    return this.db.$transaction(async (tx) => {
      const invite = await tx.wedding_shares.findUnique({
        where: { token_digest },
        select: { wedding_id: true },
      });
      if (!invite) throw new NotFoundException();
      const id = invite.wedding_id;
      const [project] = await tx.$queryRaw<{ id: string }[]>`
        SELECT w.id FROM weddings w JOIN users u ON w.owner_id=u.id
        WHERE w.id=${id}::uuid AND w.owner_id<>${partner_id}::uuid AND u.active AND w.status='PLANNING'
        FOR UPDATE OF w`;
      if (!project) throw new NotFoundException();
      const claimed = await tx.wedding_shares.updateMany({
        where: { wedding_id: id, token_digest, partner_id: null, expires_at: { gt: await clock(tx) } },
        data: { partner_id, token_digest: null, expires_at: null },
      });
      if (!claimed.count) throw new NotFoundException();
      await tx.wedding.update({ where: { id }, data: { revision: { increment: 1 } } });
      return { id };
    });
  }
}
