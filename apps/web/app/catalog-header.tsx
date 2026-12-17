import { copy } from './copy';
import type { Locale } from './catalog-types';
export function CatalogHeader({ locale, path }: { locale: Locale; path: string }) {
  const en = locale === 'en';
  const language = en ? 'km' : 'en';
  return (
    <header className="directory-header">
      <a className="brand" href={'/' + locale}>
        <span aria-hidden className="rings" />
        {copy[locale].brand}
      </a>
      <nav>
        {path.startsWith('/admin') && (
          <a href={'/' + locale + '/catalog'}>{en ? 'Wedding directory' : 'បញ្ជីសេវាមង្គលការ'}</a>
        )}
        <a href={'/' + locale}>{en ? 'My workspace' : 'គម្រោងរបស់ខ្ញុំ'}</a>
        <a className="switch-language" lang={language} href={'/' + language + path}>
          {en ? 'ខ្មែរ' : 'English'}
        </a>
      </nav>
    </header>
  );
}
