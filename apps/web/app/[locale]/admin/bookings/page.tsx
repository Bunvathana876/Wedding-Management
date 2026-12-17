import Workspace from '../../../workspace';
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <Workspace locale={locale === 'en' ? 'en' : 'km'} booking={{ admin: true }} />;
}
