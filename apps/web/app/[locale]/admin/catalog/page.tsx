import { CatalogHeader } from '../../../catalog-header';
import type { Locale } from '../../../catalog-types';
import CatalogAdmin from './editor';
export default async function AdminPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  return (
    <>
      <CatalogHeader locale={locale} path="/admin/catalog" />
      <CatalogAdmin locale={locale} />
    </>
  );
}
