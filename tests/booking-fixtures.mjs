import { catalogFixtures } from './catalog-fixtures.mjs';

export function bookingFixtures() {
  const fixture = catalogFixtures();
  const { db, shops, categories, marker } = fixture;
  async function catalog() {
    const category = await db.categories.create({ data: { name_en: 'Music ' + marker, name_km: 'តន្ត្រី' } });
    categories.push(category.id);
    const shop = await db.shops.create({
      data: {
        active: true,
        published: true,
        phone: '012123456',
        shop_categories: { create: { category_id: category.id } },
        shop_translations: {
          create: [
            { locale: 'en', name: 'Orchid ' + marker, description: 'Music' },
            { locale: 'km', name: 'អ័រគីដេ ' + marker, description: 'តន្ត្រី' },
          ],
        },
      },
    });
    shops.push(shop.id);
    const resource = await db.resources.create({ data: { shop_id: shop.id, name: 'Ensemble ' + marker } });
    const pkg = await db.packages.create({
      data: {
        shop_id: shop.id,
        active: true,
        published: true,
        advertised_usd: 300,
        package_translations: {
          create: [
            { locale: 'en', name: 'Wedding music ' + marker, inclusions: 'Two musicians' },
            { locale: 'km', name: 'ភ្លេងការ ' + marker, inclusions: 'តន្ត្រីករពីរនាក់' },
          ],
        },
      },
    });
    await db.package_resources.create({
      data: { package_id: pkg.id, shop_id: shop.id, resource_id: resource.id },
    });
    return { resourceId: resource.id, packageId: pkg.id, shopId: shop.id };
  }
  async function event(ownerId, day = 1) {
    const project = await db.wedding.create({
      data: { name: 'Our wedding ' + marker, ownerId, notes: 'Private note', partnerOne: 'Private name' },
    });
    const startsAt = new Date(Date.UTC(2035, 3, day, 2)).toISOString();
    const endsAt = new Date(Date.UTC(2035, 3, day, 5)).toISOString();
    const ceremony = await db.events.create({
      data: {
        wedding_id: project.id,
        name: 'Reception ' + marker,
        starts_at: startsAt,
        ends_at: endsAt,
        location: 'Kampot',
        description: 'Private schedule',
      },
    });
    return { eventId: ceremony.id, startsAt, endsAt };
  }
  return { ...fixture, catalog, event };
}
