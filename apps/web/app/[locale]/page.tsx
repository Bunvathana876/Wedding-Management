import { cookies } from 'next/headers';
import Workspace from '../workspace';
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const anonymous = !(await cookies()).has('wm_session');
  return <Workspace anonymous={anonymous} locale={locale === 'en' ? 'en' : 'km'} />;
}
