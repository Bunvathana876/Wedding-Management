import { notFound } from 'next/navigation';
import type { Locale, ShopSummary, ShopDetail, Category, PackageDetail } from '../../../catalog-types';
import { translated, categoryName, locationName, caption, money } from '../../../catalog-types';
import { CatalogHeader } from '../../../catalog-header';
import { CatalogPhoto } from '../../../catalog-photo';
export const dynamic = 'force-dynamic';
type Search = Record<string, string | string[] | undefined>;
type Results<T> = { items: T[]; total: number; page: number; size: number };
async function read<T>(path: string): Promise<T | null> {
  const res = await fetch(
    (process.env.API_INTERNAL_URL || 'http://127.0.0.1:4000') + '/api/catalog/' + path,
    { cache: 'no-store' },
  );
  if (res.status === 404) notFound();
  if (res.status === 400) return null;
  if (!res.ok) throw new Error('Catalog unavailable');
  return res.json();
}
function categoriesOf(shop: ShopSummary, locale: Locale) {
  return shop.shop_categories.map((x) => categoryName(x.categories, locale)).join(' · ');
}
function contact(shop: ShopSummary, locale: Locale) {
  return (
    <p className="address">
      {locationName(shop, locale)}{' '}
      {shop.phone && (
        <>
          {' '}
          ·{' '}
          <a dir="ltr" href={'tel:' + shop.phone.replace(/[^+0-9]/g, '')}>
            {shop.phone}
          </a>
        </>
      )}
    </p>
  );
}
export default async function CatalogPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale; detail?: string[] }>;
  searchParams: Promise<Search>;
}) {
  const { locale, detail = [] } = await params,
    raw = await searchParams;
  const t = (en: string, km: string) => (locale === 'en' ? en : km);
  const base = '/' + locale + '/catalog';
  const view = raw.view === 'packages' ? 'packages' : 'shops';
  const filters = new URLSearchParams();
  for (const key of ['q', 'category', 'location', 'min', 'max', 'page', 'size']) {
    const v = raw[key];
    if (typeof v === 'string' && v.trim()) filters.set(key, v.trim());
  }
  function link(path = '', mode = view, page = filters.get('page')) {
    const next = new URLSearchParams(filters);
    if (mode === 'packages') next.set('view', mode);
    if (page) next.set('page', page);
    else next.delete('page');
    return base + path + (next.size ? '?' + next : '');
  }
  const home = (
    <a className="back" href={link()}>
      ← {t('Wedding directory', 'បញ្ជីសេវាមង្គលការ')}
    </a>
  );
  const shopPath = (id: string) => link('/shops/' + id);
  const packagePath = (id: string) => link('/packages/' + id);
  const path = detail.length ? '/' + detail.join('/') : '';
  let content;
  if (detail.length) {
    if (
      detail.length !== 2 ||
      !['shops', 'packages'].includes(detail[0]) ||
      !/^([a-f\d]{8})(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(detail[1])
    )
      notFound();
    if (detail[0] === 'shops') {
      const shop = await read<ShopDetail>(detail.join('/'));
      if (!shop) notFound();
      const tr = translated(shop.shop_translations, locale);
      const photos = shop.shop_media.filter((m) => m.kind === 'PHOTO');
      const videos = shop.shop_media.filter((m) => m.kind === 'VIDEO');
      content = (
        <>
          {home}
          <div className="feature">
            {photos.length > 0 && <CatalogPhoto item={photos[0]} locale={locale} />}
            <div>
              <div className="category-line">{categoriesOf(shop, locale)}</div>
              <h1>{tr?.name}</h1>
              {contact(shop, locale)}
              <p className="prose">{tr?.description}</p>
              {videos.map((m) => (
                <p key={m.id}>
                  <a href={m.url} target="_blank" rel="noreferrer">
                    {t('Watch video', 'មើលវីដេអូ')} · {caption(m, locale)} ↗
                  </a>
                </p>
              ))}
            </div>
          </div>
          <h2 className="subhead">{t('Service packages', 'កញ្ចប់សេវា')}</h2>
          {shop.packages.length === 0 && <p>{t('No published packages.', 'មិនទាន់មានកញ្ចប់សេវា។')}</p>}
          <div className="tiles">
            {shop.packages.map((p) => {
              const tr = translated(p.package_translations, locale);
              return (
                <a key={p.id} className="package-row" href={packagePath(p.id)}>
                  <h3>{tr?.name}</h3>
                  <p>{tr?.description}</p>
                  <strong>{money(p.advertised_usd)} ↗</strong>
                </a>
              );
            })}
          </div>
          {photos.length > 1 && (
            <div className="tiles gallery">
              {photos.slice(1).map((m) => (
                <figure key={m.id}>
                  <CatalogPhoto item={m} locale={locale} />
                  <figcaption>{caption(m, locale)}</figcaption>
                </figure>
              ))}
            </div>
          )}
        </>
      );
    } else {
      const p = await read<PackageDetail>(detail.join('/'));
      if (!p) notFound();
      const tr = translated(p.package_translations, locale);
      const shop = p.shops;
      content = (
        <>
          {home}
          <div className="feature">
            {shop.shop_media.length > 0 && <CatalogPhoto item={shop.shop_media[0]} locale={locale} />}
            <div>
              <a href={shopPath(shop.id)}>{translated(shop.shop_translations, locale)?.name} ↗</a>
              <h1>{tr?.name}</h1>
              <strong className="price">{money(p.advertised_usd)}</strong>
              <div>
                <a className="booking-button" href={'/' + locale + '/bookings?package=' + p.id}>
                  {t('Request booking', 'ស្នើសុំកក់សេវា')}
                </a>
              </div>
              <p className="prose">{tr?.description}</p>
              <h2>{t('Included services', 'សេវាដែលរួមបញ្ចូល')}</h2>
              <p className="prose">{tr?.inclusions}</p>
              <h2>{t('Contact the shop', 'ទាក់ទងហាង')}</h2>
              {contact(shop, locale)}
              <p>{t('Arrange payment directly with the shop.', 'សូមទូទាត់ប្រាក់ដោយផ្ទាល់ជាមួយហាង។')}</p>
            </div>
          </div>
        </>
      );
    }
  } else {
    const [result, categories] = await Promise.all([
      read<Results<ShopDetail | PackageDetail>>(view + '?' + filters),
      read<Category[]>('categories'),
    ]);
    const services = view === 'packages';
    const reset = base + (services ? '?view=packages' : '');
    content = (
      <>
        <div className="directory-top">
          <h1>{t('Wedding directory', 'បញ្ជីសេវាមង្គលការ')}</h1>
          <nav className="view-switch">
            {(['shops', 'packages'] as const).map((mode) => (
              <a key={mode} aria-current={mode === view ? 'page' : undefined} href={link('', mode, null)}>
                {mode === 'shops' ? t('Shops', 'ហាង') : t('Service packages', 'កញ្ចប់សេវា')}
              </a>
            ))}
          </nav>
        </div>
        <form className="filters" action={base}>
          {services && <input type="hidden" name="view" value="packages" />}
          <label>
            {t('Search', 'ស្វែងរក')}
            <input
              name="q"
              type="search"
              maxLength={160}
              placeholder={t('Shop or service name', 'ឈ្មោះហាង ឬសេវាកម្ម')}
              defaultValue={filters.get('q') ?? ''}
            />
          </label>
          <label>
            {t('Category', 'ប្រភេទ')}
            <select name="category" defaultValue={filters.get('category') ?? ''}>
              <option value="">{t('All categories', 'គ្រប់ប្រភេទ')}</option>
              {categories?.map((c) => (
                <option key={c.id} value={c.id}>
                  {categoryName(c, locale)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('Location', 'ទីតាំង')}
            <input
              name="location"
              maxLength={160}
              placeholder={t('City or province', 'ក្រុង ឬខេត្ត')}
              defaultValue={filters.get('location') ?? ''}
            />
          </label>
          {(['min', 'max'] as const).map((k) => (
            <label key={k}>
              {k === 'min' ? t('Min USD', 'អប្បបរមា USD') : t('Max USD', 'អតិបរមា USD')}
              <input
                type="number"
                name={k}
                placeholder={k === 'min' ? '0' : t('Any', 'ទាំងអស់')}
                min="0"
                max="9999999999.99"
                step=".01"
                defaultValue={filters.get(k) ?? ''}
              />
            </label>
          ))}
          <button>{t('Search', 'ស្វែងរក')}</button>
        </form>
        <div className="summary">
          {result ? (
            <span>
              {result.total} {t(result.total === 1 ? 'result' : 'results', 'លទ្ធផល')}
            </span>
          ) : (
            <span role="alert">
              {t('Check your filters and price range.', 'សូមពិនិត្យតម្រង និងចន្លោះតម្លៃ។')}
            </span>
          )}
          {filters.size > 0 && <a href={reset}>{t('Clear filters', 'សម្អាតតម្រង')}</a>}
        </div>
        {result && (
          <>
            <div className="tiles">
              {result.items.map((item) => {
                const shop = 'shops' in item ? item.shops : item;
                const shopName = translated(shop.shop_translations, locale)?.name;
                const pkg = 'shops' in item ? item : item.packages[0];
                const title = services && pkg ? translated(pkg.package_translations, locale)?.name : shopName;
                return (
                  <a
                    className="listing"
                    key={item.id}
                    href={services ? packagePath(item.id) : shopPath(item.id)}
                  >
                    <CatalogPhoto item={shop.shop_media[0]} locale={locale} />
                    <div className="category-line">{categoriesOf(shop, locale)}</div>
                    <h2>{title}</h2>
                    <span className="location">
                      {services && shopName + ' · '}
                      {locationName(shop, locale)}
                    </span>
                    <div className="listing-foot">
                      <span>
                        {pkg && (
                          <>
                            {!services && t('From ', 'ចាប់ពី ')}
                            <strong>{money(pkg.advertised_usd)}</strong>
                          </>
                        )}
                      </span>
                      <span aria-hidden="true">↗</span>
                    </div>
                  </a>
                );
              })}
            </div>
            {!result.items.length && (
              <div className="empty">
                {filters.size
                  ? t(
                      'No matches. Try another name or a wider price range.',
                      'រកមិនឃើញទេ។ សូមសាកល្បងឈ្មោះផ្សេង ឬប្ដូរចន្លោះតម្លៃ។',
                    )
                  : t('No listings have been published yet.', 'មិនទាន់មានសេវាដែលបានផ្សព្វផ្សាយទេ។')}
              </div>
            )}
            <nav className="pagination">
              {result.page > 1 && (
                <a href={link('', view, String(result.page - 1))}>← {t('Previous', 'មុន')}</a>
              )}
              {result.page * result.size < result.total && (
                <a href={link('', view, String(result.page + 1))}>{t('Next', 'បន្ទាប់')} →</a>
              )}
            </nav>
          </>
        )}
      </>
    );
  }
  return (
    <>
      <CatalogHeader locale={locale} path={link(path).slice(locale.length + 1)} />
      <main className="catalog">{content}</main>
    </>
  );
}
