import { Appearance } from '../ui/appearance';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import '@fontsource-variable/inter';
import '@fontsource-variable/playfair-display';
import '@fontsource-variable/playfair-display/wght-italic.css';
import '@fontsource-variable/noto-sans-khmer';
import '@fontsource-variable/kantumruy-pro';
import '../style.css';
import '../landing.css';
import { Skip } from '../ui/primitives';
import '../catalog.css';
import '../planning/planning.css';
import '../booking/booking.css';
import '../budget/budget.css';
import '../coordination/style.css';
import '../governance/style.css';
import '../ui/workspace.css';
export const metadata = { title: 'Wedding Management' };
export default async function Layout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (locale !== 'en' && locale !== 'km') notFound();
  return (
    <html lang={locale}>
      <body>
        <Appearance />
        <Skip locale={locale} />
        {children}
      </body>
    </html>
  );
}
