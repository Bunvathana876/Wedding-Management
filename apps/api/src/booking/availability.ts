import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { visiblePackage, visibleShop } from '../catalog/public';

type Tx = Prisma.TransactionClient;
export type Interval = { starts_at: Date; ends_at: Date };

export function overlap(slot: Interval) {
  return { starts_at: { lt: slot.ends_at }, ends_at: { gt: slot.starts_at } };
}

export async function options(tx: Tx, packageId: string, slot: Interval) {
  const choices = await tx.resources.findMany({
    where: {
      active: true,
      package_resources: {
        some: { package_id: packageId, active: true, packages: { ...visiblePackage, shops: visibleShop } },
      },
    },
    select: { id: true, name: true, _count: { select: { resource_reservations: { where: overlap(slot) } } } },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
  return choices.map(({ id, name, _count }) => ({ id, name, available: !_count.resource_reservations }));
}

// A preview is advisory. Hold the qualifying catalog rows through the write so a
// simultaneous deactivation cannot invalidate the selected team mid-confirmation.
export async function eligible(tx: Tx, packageId: string, resourceId?: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT r.id FROM packages p
    JOIN shops s ON s.id=p.shop_id
    JOIN shop_categories sc ON sc.shop_id=s.id
    JOIN categories c ON c.id=sc.category_id
    JOIN package_resources pr ON pr.package_id=p.id
    JOIN resources r ON r.id=pr.resource_id
    WHERE p.id=${packageId}::uuid AND p.active AND p.published AND s.active AND s.published
      AND c.active AND pr.active AND r.active
      ${resourceId ? Prisma.sql`AND r.id=${resourceId}::uuid` : Prisma.empty}
    ORDER BY r.id,c.id LIMIT 1 FOR SHARE OF s,p,sc,c,pr,r`;
  if (!rows.length) throw new ConflictException('UNAVAILABLE_PACKAGE');
}

export async function reserve(
  tx: Tx,
  resourceId: string,
  slot: Interval,
  entry: { bookingId: string } | { reason: string },
) {
  const booking = 'bookingId' in entry ? entry.bookingId : null;
  const reason = 'reason' in entry ? entry.reason : null;
  // Let the exclusion constraint arbitrate overlapping writes from all API instances.
  const rows = await tx.$queryRaw<{ id: string }[]>`
    INSERT INTO resource_reservations(resource_id, starts_at, ends_at, booking_id, block_reason)
    VALUES (${resourceId}::uuid, ${slot.starts_at}, ${slot.ends_at}, ${booking}::uuid, ${reason})
    ON CONFLICT DO NOTHING RETURNING id`;
  if (!rows.length) throw new ConflictException('SLOT_TAKEN');
  return rows[0];
}

export async function requireResource(tx: Tx, resourceId: string) {
  const rows = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM resources WHERE active AND id=${resourceId}::uuid FOR SHARE`;
  if (!rows.length) throw new NotFoundException();
}
