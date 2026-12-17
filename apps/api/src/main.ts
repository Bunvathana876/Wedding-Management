import 'reflect-metadata';
import { BookingModule } from './booking/booking.module';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { CatalogModule } from './catalog/catalog.module';
import { installDocs } from './catalog/swagger';
import { Controller, Get, Module, ServiceUnavailableException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { Request, Response, NextFunction } from 'express';
import { AuthModule } from './auth';
import { Database, DatabaseModule } from './database';
import { WorkspaceModule } from './workspace';

@Controller()
class HealthController {
  constructor(private db: Database) {}
  @Get('health')
  async health() {
    try {
      await this.db.$queryRaw`SELECT 1`;
      return { status: 'ok' };
    } catch {
      throw new ServiceUnavailableException();
    }
  }
}
@Module({
  imports: [DatabaseModule, AuthModule, WorkspaceModule, CatalogModule, BookingModule],
  controllers: [HealthController],
})
class AppModule {}

async function main() {
  const origin = process.env.WEB_ORIGIN;
  if (!origin || new URL(origin).origin !== origin || !process.env.DATABASE_URL)
    throw new Error('Set WEB_ORIGIN and DATABASE_URL before starting.');
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.enableShutdownHooks();
  app.setGlobalPrefix('api');
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers.origin !== origin)
      return res.sendStatus(403);
    next();
  });
  installDocs(app);
  await app.listen(Number(process.env.API_PORT ?? 4000));
}
void main();
