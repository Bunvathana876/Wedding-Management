import { Controller, Get, NotFoundException, Param, ParseUUIDPipe, Query, Res } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';
import { Database } from '../database';
import { fields, invalid, price, str, uuid } from './input';
import { mediaFields } from './admin';

const activeCategory = { categories: { active: true } };
export const visibleShop = { active: true, published: true, shop_categories: { some: activeCategory } };
export const visiblePackage = {
  active: true,
  published: true,
  package_resources: { some: { active: true, resources: { active: true } } },
};
const categories = {
  where: activeCategory,
  include: { categories: true },
  orderBy: { category_id: 'asc' },
} as const;
const portfolio = { where: { active: true }, select: mediaFields, orderBy: { id: 'asc' } } as const;
const shopSummary = {
  shop_translations: true,
  shop_categories: categories,
  shop_media: { ...portfolio, where: { active: true, kind: 'PHOTO' }, take: 1 },
} as const;
const priceOrder: Prisma.packagesOrderByWithRelationInput[] = [{ advertised_usd: 'asc' }, { id: 'asc' }];

function integer(v: unknown, fallback: number, max: number) {
  if (v === undefined) return fallback;
  if (typeof v !== 'string' || !/^\d+$/.test(v) || Number(v) < 1 || Number(v) > max)
    invalid('Invalid pagination');
  return Number(v);
}
function contains(value: unknown) {
  return { contains: str(value).replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' as const };
}
export function directoryQuery(query: unknown) {
  const q = fields(query, ['q', 'category', 'location', 'min', 'max', 'page', 'size']);
  const page = integer(q.page, 1, 100000),
    size = integer(q.size, 12, 48);
  const shop: Prisma.shopsWhereInput = { ...visibleShop };
  const amount = {
    gte: q.min === undefined ? undefined : price(q.min),
    lte: q.max === undefined ? undefined : price(q.max),
  };
  if (amount.gte && amount.lte && Number(amount.gte) > Number(amount.lte)) invalid('Invalid price range');
  if (q.location) shop.OR = [{ location: contains(q.location) }, { location_km: contains(q.location) }];
  if (q.category) shop.shop_categories = { some: { category_id: uuid(q.category), ...activeCategory } };
  const packages: Prisma.packagesWhereInput = { ...visiblePackage, advertised_usd: amount };
  // A shop name match includes all its in-budget packages. Otherwise the same
  // package must match both the search term and the price range.
  const where: Prisma.shopsWhereInput = { ...shop };
  if (q.q) {
    const name = contains(q.q);
    const byShop = { shop_translations: { some: { OR: [{ name }, { description: name }] } } };
    packages.OR = [
      { shops: byShop },
      { package_translations: { some: { OR: [{ name }, { description: name }, { inclusions: name }] } } },
    ];
    where.AND = [{ OR: [byShop, { packages: { some: packages } }] }];
  }
  if (amount.gte || amount.lte) where.packages = { some: packages };
  return { where, shop, packages, page, size };
}

@Controller('catalog')
export class PublicCatalog {
  constructor(private db: Database) {}
  @Get('categories')
  categories() {
    return this.db.categories.findMany({ where: { active: true }, orderBy: { name_en: 'asc' } });
  }
  @Get('shops')
  async directory(@Query() query: unknown) {
    const { where, packages, page, size } = directoryQuery(query);
    const [total, items] = await this.db.$transaction(
      [
        this.db.shops.count({ where }),
        this.db.shops.findMany({
          where,
          orderBy: { id: 'asc' },
          skip: (page - 1) * size,
          take: size,
          include: {
            ...shopSummary,
            packages: {
              where: packages,
              orderBy: priceOrder,
              take: 1,
              select: { id: true, advertised_usd: true, package_translations: true },
            },
          },
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return { items, total, page, size };
  }
  @Get('packages')
  async services(@Query() query: unknown) {
    const { shop, packages, page, size } = directoryQuery(query);
    const where = { ...packages, shops: shop };
    const [total, items] = await this.db.$transaction(
      [
        this.db.packages.count({ where }),
        this.db.packages.findMany({
          where,
          orderBy: priceOrder,
          skip: (page - 1) * size,
          take: size,
          include: { package_translations: true, shops: { include: shopSummary } },
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return { items, total, page, size };
  }
  @Get('shops/:id')
  async shop(@Param('id', ParseUUIDPipe) id: string) {
    const shop = await this.db.shops.findFirst({
      where: { id, ...visibleShop },
      include: {
        shop_translations: true,
        shop_categories: categories,
        shop_media: portfolio,
        packages: { where: visiblePackage, include: { package_translations: true }, orderBy: priceOrder },
      },
    });
    if (!shop) throw new NotFoundException();
    return shop;
  }
  @Get('packages/:id')
  async package(@Param('id', ParseUUIDPipe) id: string) {
    const pkg = await this.db.packages.findFirst({
      where: { id, ...visiblePackage, shops: visibleShop },
      include: {
        package_translations: true,
        shops: { include: shopSummary },
      },
    });
    if (!pkg) throw new NotFoundException();
    return pkg;
  }
  @Get('photos/:id')
  async photo(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const item = await this.db.shop_media.findFirst({
      where: { id, active: true, kind: 'PHOTO', shops: visibleShop },
      select: { photo: true },
    });
    if (!item?.photo) throw new NotFoundException();
    res.set('X-Content-Type-Options', 'nosniff').type('image/webp').send(Buffer.from(item.photo));
  }
}
