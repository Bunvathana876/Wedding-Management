import { Recovery } from '../../governance/account';
export const metadata = {
  title: 'Wedding Management',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <Recovery locale={locale === 'en' ? 'en' : 'km'} />;
}
