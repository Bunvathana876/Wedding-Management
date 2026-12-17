'use client';
import { useParams } from 'next/navigation';
import { CatalogHeader } from '../../catalog-header';

export default function CatalogError({ reset }: { reset: () => void }) {
  const locale = useParams().locale === 'km' ? 'km' : 'en';
  return (
    <>
      <CatalogHeader locale={locale} path="/catalog" />
      <main className="catalog">
        <p role="alert">
          {locale === 'en' ? 'The directory could not load.' : 'មិនអាចផ្ទុកបញ្ជីសេវាមង្គលការបានទេ។'}
        </p>
        <button onClick={reset}>{locale === 'en' ? 'Try again' : 'ព្យាយាមម្ដងទៀត'}</button>
      </main>
    </>
  );
}
