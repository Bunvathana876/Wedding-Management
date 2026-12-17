import { Module } from '@nestjs/common';
import { AuthModule } from '../auth';
import { AdminGuard, CatalogAdmin } from './admin';
import { PublicCatalog } from './public';

@Module({
  imports: [AuthModule],
  controllers: [CatalogAdmin, PublicCatalog],
  providers: [AdminGuard],
})
export class CatalogModule {}
