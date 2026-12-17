import { Invitation } from '../../coordination/invitation';
export const metadata = {
  title: 'RSVP · Wedding Management',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <Invitation locale={locale === 'en' ? 'en' : 'km'} />;
}
