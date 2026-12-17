import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import '../style.css';
import '../catalog.css';
import '../planning/planning.css';
import '../booking/booking.css';
import '../budget/budget.css';
import '../coordination/style.css';
import '../governance/style.css';
export const metadata = {title:'Wedding Management'};
export default async function Layout({children,params}:{children:ReactNode;params:Promise<{locale:string}>}) {
  const {locale} = await params;
  if (locale !== 'en' && locale !== 'km') notFound();
  return <html lang={locale}><body>{children}</body></html>;
}
