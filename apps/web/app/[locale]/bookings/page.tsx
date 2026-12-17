import Workspace from '../../workspace';
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ package?: string }>;
}) {
  const { locale } = await params;
  const selected = (await searchParams).package;
  return (
    <Workspace
      locale={locale === 'en' ? 'en' : 'km'}
      booking={{ admin: false, packageId: typeof selected === 'string' ? selected : undefined }}
    />
  );
}
