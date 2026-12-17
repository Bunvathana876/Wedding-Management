import Workspace from '../../../../workspace';
export default async function Page({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  return <Workspace locale={locale === 'en' ? 'en' : 'km'} projectId={id} section="checklist" />;
}
