import { randomUUID, randomBytes, createHash } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

export function catalogFixtures() {
  const db = new PrismaClient();
  const users = [],
    shops = [],
    categories = [];
  const marker = randomUUID().slice(0, 8);
  async function session(role) {
    const token = randomBytes(32).toString('hex');
    const user = await db.user.create({
      data: {
        email: randomUUID() + '@example.test',
        passwordHash: 'no-login',
        role,
        sessions: {
          create: {
            digest: createHash('sha256').update(token).digest('hex'),
            expiresAt: new Date(Date.now() + 600000),
          },
        },
      },
    });
    users.push(user.id);
    return token;
  }
  async function cleanup() {
    try {
      await db.$transaction(async (tx) => {
        // Only records created for these tests, including their audit entries.
        const shopId = { in: shops };
        const ownedBookings = await tx.bookings.findMany({
          where: { events: { weddings: { ownerId: { in: users } } } },
          select: { id: true },
        });
        await tx.audit_logs.deleteMany({
          where: {
            OR: [
              { actor_id: { in: users } },
              { entity_id: { in: [...users, ...ownedBookings.map((b) => b.id)] } },
            ],
          },
        });
        const weddingScope = { weddings: { ownerId: { in: users } } };
        await tx.notifications.deleteMany({ where: { user_id: { in: users } } });
        await tx.guest_checkins.deleteMany({ where: { guest: weddingScope } });
        await tx.invitations.deleteMany({ where: { guests: weddingScope } });
        await tx.guests.deleteMany({ where: weddingScope });
        await tx.tasks.deleteMany({ where: weddingScope });
        const budget = { weddings: { ownerId: { in: users } } };
        await tx.expenses.deleteMany({ where: { allocations: { budgets: budget } } });
        await tx.allocations.deleteMany({ where: { budgets: budget } });
        await tx.budgets.deleteMany({ where: budget });
        const booked = { events: { weddings: { ownerId: { in: users } } } };
        await tx.resource_reservations.deleteMany({ where: { resources: { shop_id: shopId } } });
        await tx.booking_history.deleteMany({ where: { bookings: booked } });
        await tx.cancellation_requests.deleteMany({ where: { bookings: booked } });
        await tx.bookings.deleteMany({ where: booked });
        await tx.events.deleteMany({ where: { weddings: { ownerId: { in: users } } } });
        await tx.wedding.deleteMany({ where: { ownerId: { in: users } } });
        await tx.package_resources.deleteMany({ where: { shop_id: shopId } });
        await tx.package_translations.deleteMany({ where: { packages: { shop_id: shopId } } });
        await tx.packages.deleteMany({ where: { shop_id: shopId } });
        await tx.resources.deleteMany({ where: { shop_id: shopId } });
        await tx.shop_categories.deleteMany({ where: { shop_id: shopId } });
        await tx.shop_media.deleteMany({ where: { shop_id: shopId } });
        await tx.shop_translations.deleteMany({ where: { shop_id: shopId } });
        await tx.shops.deleteMany({ where: { id: shopId } });
        await tx.categories.deleteMany({ where: { id: { in: categories } } });
        await tx.user.deleteMany({ where: { id: { in: users } } });
      });
    } finally {
      await db.$disconnect();
    }
  }
  return { db, users, shops, categories, marker, session, cleanup };
}
