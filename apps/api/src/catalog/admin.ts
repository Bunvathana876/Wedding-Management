import {
  Body,
  CanActivate,
  ConflictException,
  Controller,
  Delete,
  ExecutionContext,
  Get,
  Injectable,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { Prisma } from '@prisma/client';
import { SessionGuard, AuthRequest } from '../auth';
import { Database } from '../database';
import { bool, cleanPhoto, fields, ids, invalid, mediaUrl, PhotoFile, price, str, uuid } from './input';

@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    return ctx.switchToHttp().getRequest<AuthRequest>().account.role === 'ADMIN';
  }
}
export const mediaFields = {
  id: true,
  shop_id: true,
  active: true,
  kind: true,
  url: true,
  caption_en: true,
  caption_km: true,
} as const;
const shopInclude = { shop_translations: true, shop_categories: true };
const packageInclude = { package_translations: true, package_resources: { where: { active: true } } };
const upload = FileInterceptor('photo', {
  limits: { fileSize: 4 * 1024 * 1024, files: 1, fields: 1, fieldSize: 16384, parts: 3 },
});
const common = ['active'],
  names = ['name_en', 'name_km'],
  details = ['description_en', 'description_km'];
export const catalogFields: Record<string, string[]> = {
  categories: [...common, ...names],
  shops: [...common, ...names, ...details, 'published', 'location', 'location_km', 'phone', 'categoryIds'],
  packages: [
    ...common,
    ...names,
    ...details,
    'published',
    'shop_id',
    'advertised_usd',
    'inclusions_en',
    'inclusions_km',
    'resourceIds',
  ],
  resources: [...common, 'shop_id', 'name'],
  media: [...common, 'shop_id', 'kind', 'url', 'caption_en', 'caption_km'],
};
@UseGuards(SessionGuard, AdminGuard)
@Controller('admin/catalog')
export class CatalogAdmin {
  constructor(private db: Database) {}
  @Get()
  async list() {
    const orderBy = { id: 'asc' } as const;
    const [categories, shops, packages, resources, media] = await this.db.$transaction(
      [
        this.db.categories.findMany({ orderBy }),
        this.db.shops.findMany({ orderBy, include: shopInclude }),
        this.db.packages.findMany({ orderBy, include: packageInclude }),
        this.db.resources.findMany({ orderBy }),
        this.db.shop_media.findMany({ orderBy, select: mediaFields }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return { categories, shops, packages, resources, media };
  }
  @Get('photos/:id')
  async preview(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const media = await this.db.shop_media.findUnique({ where: { id }, select: { photo: true } });
    if (!media?.photo) throw new NotFoundException();
    res.set('X-Content-Type-Options', 'nosniff').type('image/webp').send(Buffer.from(media.photo));
  }
  @Post(':type')
  @UseInterceptors(upload)
  create(
    @Req() req: AuthRequest,
    @Param('type') type: string,
    @Body() data: unknown,
    @UploadedFile() file?: PhotoFile,
  ) {
    return this.save(req.account.id, type, undefined, data, file);
  }
  @Put(':type/:id')
  @UseInterceptors(upload)
  edit(
    @Req() req: AuthRequest,
    @Param('type') type: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: unknown,
    @UploadedFile() file?: PhotoFile,
  ) {
    return this.save(req.account.id, type, id, data, file);
  }
  private async write<T extends { id: string }>(
    actor: string,
    action: string,
    work: (tx: Prisma.TransactionClient) => Promise<T>,
  ) {
    try {
      return await this.db.$transaction(
        async (tx) => {
          const result = await work(tx);
          await tx.audit_logs.create({ data: { actor_id: actor, action, entity_id: result.id } });
          return result;
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code === 'P2025') throw new NotFoundException();
        if (['P2002', 'P2034'].includes(e.code)) throw new ConflictException();
        if (e.code === 'P2003') invalid('Invalid related record');
      }
      throw e;
    }
  }
  @Delete(':type/:id')
  deactivate(@Req() req: AuthRequest, @Param('type') type: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.write(req.account.id, 'catalog.' + type + '.deactivate', async (tx) => {
      const where = { id },
        data = { active: false };
      switch (type) {
        case 'categories':
          return tx.categories.update({ where, data });
        case 'shops':
          return tx.shops.update({ where, data });
        case 'packages':
          return tx.packages.update({ where, data });
        case 'resources':
          return tx.resources.update({ where, data });
        case 'media':
          return tx.shop_media.update({ where, data, select: mediaFields });
        default:
          throw new NotFoundException();
      }
    });
  }
  private async save(actor: string, type: string, id: string | undefined, input: unknown, file?: PhotoFile) {
    if (!Object.hasOwn(catalogFields, type)) throw new NotFoundException();
    if (file) {
      if (type !== 'media') invalid('Unexpected upload');
      const multipart = fields(input, ['metadata']);
      try {
        input = JSON.parse(str(multipart.metadata, 16384));
      } catch {
        invalid('Invalid metadata');
      }
    }
    const b = fields(input, catalogFields[type]),
      active = bool(b.active);
    const photo = file ? await cleanPhoto(file) : undefined;
    return this.write(actor, 'catalog.' + type + (id ? '.edit' : '.create'), async (tx) => {
      if (type === 'categories') {
        const data = { active, name_en: str(b.name_en), name_km: str(b.name_km) };
        return id ? tx.categories.update({ where: { id }, data }) : tx.categories.create({ data });
      }
      if (type === 'shops') {
        const data = {
          active,
          published: bool(b.published),
          location: str(b.location),
          location_km: b.location_km ? str(b.location_km) : null,
          phone: str(b.phone, 48),
        };
        const categoryIds = ids(b.categoryIds);
        if (
          data.published &&
          active &&
          !(await tx.categories.count({ where: { id: { in: categoryIds }, active: true } }))
        )
          invalid('An active category is required');
        const shop = id ? await tx.shops.update({ where: { id }, data }) : await tx.shops.create({ data });
        for (const locale of ['en', 'km']) {
          const translation = {
            name: str(b['name_' + locale]),
            description: str(b['description_' + locale], 4000),
          };
          const key = { shop_id: shop.id, locale };
          await tx.shop_translations.upsert({
            where: { shop_id_locale: key },
            create: { ...key, ...translation },
            update: translation,
          });
        }
        await tx.shop_categories.deleteMany({ where: { shop_id: shop.id } });
        await tx.shop_categories.createMany({
          data: categoryIds.map((category_id) => ({ category_id, shop_id: shop.id })),
        });
        return shop;
      }
      const shop_id = uuid(b.shop_id);
      if (type === 'resources') {
        const data = { active, name: str(b.name) };
        return id
          ? tx.resources.update({ where: { id, shop_id }, data })
          : tx.resources.create({ data: { ...data, shop_id } });
      }
      if (type === 'media') {
        const kind = str(b.kind);
        if (kind !== 'PHOTO' && kind !== 'VIDEO') invalid('Unsupported media type');
        if (photo && (kind !== 'PHOTO' || b.url)) invalid('Choose a single photo source');
        const data = { active, kind, caption_en: str(b.caption_en), caption_km: str(b.caption_km) };
        let url = '',
          stored: Uint8Array<ArrayBuffer> | null | undefined = photo;
        if (!photo && b.url) {
          url = mediaUrl(kind, b.url);
          stored = null;
        }
        if (!photo && !url) {
          if (
            !id ||
            kind !== 'PHOTO' ||
            !(await tx.shop_media.count({ where: { id, shop_id, photo: { not: null } } }))
          )
            invalid('Media source required');
        }
        const values = { ...data, url, photo: stored };
        return id
          ? tx.shop_media.update({ where: { id, shop_id }, data: values, select: mediaFields })
          : tx.shop_media.create({ data: { ...values, shop_id }, select: mediaFields });
      }
      const resourceIds = ids(b.resourceIds);
      if (active && b.published && !resourceIds.length) invalid('An active resource is required');
      if (
        (await tx.resources.count({ where: { id: { in: resourceIds }, shop_id, active: true } })) !==
        resourceIds.length
      )
        invalid('Choose active resources owned by this shop');
      const data = { active, published: bool(b.published), advertised_usd: price(b.advertised_usd) };
      const pkg = id
        ? await tx.packages.update({ where: { id, shop_id }, data })
        : await tx.packages.create({ data: { ...data, shop_id } });
      for (const locale of ['en', 'km']) {
        const translation = {
          name: str(b['name_' + locale]),
          description: str(b['description_' + locale], 4000),
          inclusions: str(b['inclusions_' + locale], 4000),
        };
        const key = { package_id: pkg.id, locale };
        await tx.package_translations.upsert({
          where: { package_id_locale: key },
          create: { ...key, ...translation },
          update: translation,
        });
      }
      await tx.package_resources.updateMany({ where: { package_id: pkg.id }, data: { active: false } });
      for (const resource_id of resourceIds) {
        const key = { package_id: pkg.id, resource_id };
        await tx.package_resources.upsert({
          where: { package_id_resource_id: key },
          update: { active: true },
          create: { ...key, shop_id },
        });
      }
      return pkg;
    });
  }
}
