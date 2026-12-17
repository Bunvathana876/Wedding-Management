const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
// Stable fixture keys make repeated development seeds safe after an administrator edits a record.
const key = (group, n) => `20000000-0000-4000-8000-${String(group * 100 + n).padStart(12, '0')}`;
const samples = [
  [
    'Venues',
    'ទីតាំងពិធី',
    'Lotus Garden',
    'សួនផ្កាឈូក',
    'Phnom Penh',
    'Garden reception',
    'ពិធីជប់លៀងក្នុងសួន',
    'Garden, tables and lighting',
    'សួន តុ និងភ្លើងបំភ្លឺ',
    'Garden pavilion',
    850,
    'photo-1519225421980-715cb0215aed',
  ],
  [
    'Photography',
    'ថតរូប',
    'Tonle Studio',
    'ស្ទូឌីយោទន្លេ',
    'Siem Reap',
    'Portrait session',
    'ការថតរូបគូស្វាមីភរិយា',
    'Two photographers and edited portraits',
    'អ្នកថតរូបពីរនាក់ និងរូបថតកែរួច',
    'Portrait team',
    240,
    'photo-1523438885200-e635ba2c371e',
  ],
  [
    'Florists',
    'ផ្កាតុបតែង',
    'Jasmine Atelier',
    'សិប្បកម្មផ្កាម្លិះ',
    'Battambang',
    'Ceremony flowers',
    'ផ្កាសម្រាប់ពិធី',
    'Bouquet, entrance flowers and setup',
    'បាច់ផ្កា ផ្កាច្រកចូល និងការរៀបចំ',
    'Floral team',
    180,
    'photo-1519741497674-611481863552',
  ],
];
async function seed() {
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`INSERT INTO languages(code) VALUES ('en'),('km') ON CONFLICT DO NOTHING`;
    if (process.env.SEED_CATALOG !== '1') return;
    for (const [n, row] of samples.entries()) {
      const [cat, catKm, en, km, location, pkg, pkgKm, inclusions, incKm, resource, usd, image] = row;
      const shop_id = key(2, n),
        category_id = key(1, n),
        resource_id = key(3, n),
        package_id = key(4, n);
      if (await tx.shops.findUnique({ where: { id: shop_id } })) continue;
      const category = await tx.categories.upsert({
        where: { name_en: cat },
        create: { id: category_id, name_en: cat, name_km: catKm },
        update: {},
      });
      await tx.shops.create({
        data: {
          id: shop_id,
          published: true,
          location,
          location_km: ['ភ្នំពេញ', 'សៀមរាប', 'បាត់ដំបង'][n],
          phone: '000 000 00' + n,
          shop_categories: { create: { category_id: category.id } },
          shop_translations: {
            create: [
              {
                locale: 'en',
                name: en,
                description: en + ' offers ' + cat.toLowerCase() + ' for weddings in ' + location + '.',
              },
              { locale: 'km', name: km, description: km + ' ផ្តល់សេវា' + catKm + 'សម្រាប់ពិធីមង្គលការ។' },
            ],
          },
        },
      });
      await tx.resources.create({ data: { id: resource_id, shop_id, name: resource } });
      await tx.packages.create({
        data: {
          id: package_id,
          shop_id,
          active: true,
          published: true,
          advertised_usd: usd,
          package_translations: {
            create: [
              { locale: 'en', name: pkg, description: 'A wedding service from ' + en + '.', inclusions },
              { locale: 'km', name: pkgKm, description: 'សេវាមង្គលការរបស់' + km + '។', inclusions: incKm },
            ],
          },
        },
      });
      await tx.package_resources.create({ data: { package_id, resource_id, shop_id } });
      await tx.shop_media.create({
        data: {
          id: key(5, n),
          shop_id,
          kind: 'PHOTO',
          url: 'https://images.unsplash.com/' + image,
          active: true,
          caption_en: 'Wedding inspiration',
          caption_km: 'គំនិតសម្រាប់ពិធីមង្គលការ',
        },
      });
    }
  });
}
seed()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
