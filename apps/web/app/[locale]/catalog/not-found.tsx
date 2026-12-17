'use client';
import { useParams } from 'next/navigation';
import { CatalogHeader } from '../../catalog-header';

export default function UnavailableListing() {
  const locale = useParams().locale === 'km' ? 'km' : 'en';
  return (
    <>
      <CatalogHeader locale={locale} path="/catalog" />
      <main className="catalog">
        <h1>{locale === 'en' ? 'Listing unavailable' : 'មិនមានព័ត៌មាននេះទេ'}</h1>
        <a href={'/' + locale + '/catalog'}>
          {locale === 'en' ? 'Back to the directory' : 'ត្រឡប់ទៅបញ្ជីសេវាមង្គលការ'}
        </a>
      </main>
    </>
  );
}
