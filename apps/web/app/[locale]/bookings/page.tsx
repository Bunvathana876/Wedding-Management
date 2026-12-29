import Workspace from '../../workspace';
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ package?: string; view?: string }>;
}) {
  const { locale } = await params;
  const { package: selected, view } = await searchParams;
  return (
    <Workspace
      locale={locale === 'en' ? 'en' : 'km'}
      booking={{
        admin: false,
        packageId: typeof selected === 'string' ? selected : undefined,
        view: view === 'pending' || view === 'history' ? view : 'active',
      }}
    />
  );
}
