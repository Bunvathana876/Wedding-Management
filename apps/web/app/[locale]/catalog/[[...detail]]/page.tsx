import { Shortlist } from '../../../ui/shortlist';
import { notFound } from 'next/navigation';
import type { Locale, ShopSummary, ShopDetail, Category, PackageDetail } from '../../../catalog-types';
import { translated, categoryName, locationName, caption, money } from '../../../catalog-types';
import { PublicHeader } from '../../../ui/navigation';
import { FilterDrawer, Gallery, OrderSelect } from '../../../ui/directory';
import { BookingLink, Listing, PackageActions } from '../../../listing';
import { GitCompareArrows, X, ArrowUpRight, Search as SearchIcon } from 'lucide-react';

export const dynamic = 'force-dynamic';
type Search = Record<string, string | string[] | undefined>;
type Results<T> = { items: T[]; total: number; page: number; size: number };
async function read<T>(path: string, optional = false): Promise<T | null> {
  const res = await fetch(
    (process.env.API_INTERNAL_URL || 'http://127.0.0.1:4000') + '/api/catalog/' + path,
    { cache: 'no-store' },
  );
  if (res.status === 404 && !optional) notFound();
  if (res.status === 404) return null;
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
  const order = typeof raw.order === 'string' && ['name', 'low', 'high'].includes(raw.order) ? raw.order : '';
  const selected =
    typeof raw.compare === 'string'
      ? Array.from(
          new Set(
            raw.compare
              .toLowerCase()
              .split(',')
              .filter((id) => /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)),
          ),
        ).slice(0, 3)
      : [];
  function link(path = '', mode = view, page = filters.get('page'), compare = selected) {
    const next = new URLSearchParams(filters);
    if (compare.length) next.set('compare', compare.join(','));
    if (order) next.set('order', order);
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
            {photos.length > 0 && <Gallery photos={photos} locale={locale} />}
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
                <article key={p.id} className="package-row">
                  <h3 id={'package-' + p.id}>
                    <a className="listing-link" href={packagePath(p.id)}>
                      {tr?.name} <ArrowUpRight size={18} aria-hidden />
                    </a>
                  </h3>
                  <p>{tr?.description}</p>
                  <PackageActions item={p} locale={locale} />
                </article>
              );
            })}
          </div>
        </>
      );
    } else {
      const p = await read<PackageDetail>(detail.join('/'));
      if (!p) notFound();
      const tr = translated(p.package_translations, locale);
      const shop = p.shops;
      const portfolio = await read<ShopDetail>('shops/' + shop.id);
      const photos = (portfolio?.shop_media ?? shop.shop_media).filter((m) => m.kind === 'PHOTO');
      content = (
        <>
          {home}
          <div className="feature">
            {photos.length > 0 && <Gallery photos={photos} locale={locale} />}
            <div>
              <a href={shopPath(shop.id)}>{translated(shop.shop_translations, locale)?.name} ↗</a>
              <h1 id={'package-' + p.id}>{tr?.name}</h1>
              <strong className="price">{money(p.advertised_usd)}</strong>
              <BookingLink item={p} locale={locale} />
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
    const [result, categories, comparisons] = await Promise.all([
      read<Results<ShopDetail | PackageDetail>>(view + '?' + filters),
      read<Category[]>('categories'),
      Promise.all(
        (view === 'packages' ? selected : []).map((id) => read<PackageDetail>('packages/' + id, true)),
      ),
    ]);
    const services = view === 'packages';
    type Entry = ShopDetail | PackageDetail;
    const title = (item: Entry) =>
      translated('shops' in item ? item.package_translations : item.shop_translations, locale)?.name ?? '';
    const price = (item: Entry) => Number(('shops' in item ? item : item.packages[0])?.advertised_usd);
    const items = result?.items.slice() ?? [];
    if (order === 'name') items.sort((a, b) => title(a).localeCompare(title(b), locale));
    if (order === 'low' || order === 'high')
      items.sort((a, b) => {
        const left = price(a),
          right = price(b);
        if (!Number.isFinite(left) || !Number.isFinite(right))
          return Number.isFinite(right) ? 1 : Number.isFinite(left) ? -1 : 0;
        return order === 'low' ? left - right : right - left;
      });
    const reset =
      base +
      (services ? '?view=packages' : '') +
      (selected.length ? (services ? '&' : '?') + 'compare=' + selected.join(',') : '');
    const toggle = (id: string) =>
      link(
        '',
        view,
        filters.get('page'),
        selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id],
      ) + '#compare';
    const compareTitle = t('Compare packages', 'ប្រៀបធៀបកញ្ចប់សេវា');
    const remove = t('Remove', 'ដកចេញ');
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
          {!!selected.length && <input type="hidden" name="compare" value={selected.join(',')} />}
          {services && <input type="hidden" name="view" value="packages" />}
          <label>
            {t('Search', 'ស្វែងរក')}
            <input
              name="q"
              type="search"
              maxLength={160}
              placeholder={t('Shop or service', 'ហាង ឬសេវា')}
              defaultValue={filters.get('q') ?? ''}
            />
          </label>
          <FilterDrawer
            locale={locale}
            active={['location', 'category', 'min', 'max'].filter((key) => filters.has(key)).length}
          >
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
          </FilterDrawer>
          <OrderSelect locale={locale} order={order} paginated={!!result && result.total > result.size} />
          <button>
            <SearchIcon size={18} /> {t('Search', 'ស្វែងរក')}
          </button>
        </form>
        {services && (
          <section id="compare" className="compare">
            <div className="compare-heading">
              <h2>
                <GitCompareArrows size={20} aria-hidden /> {compareTitle} · {selected.length}/3
              </h2>
              {selected.length > 0 && (
                <a href={link('', view, filters.get('page'), [])}>
                  {t('Clear comparison', 'សម្អាតការប្រៀបធៀប')}
                </a>
              )}
            </div>
            <Shortlist locale={locale} selected={selected} />
            {selected.length < 2 && (
              <p>
                {t(
                  'Select up to three packages. Your choices stay here as you search.',
                  'ជ្រើសរើសកញ្ចប់សេវារហូតដល់បី។ ជម្រើសរបស់អ្នកនៅដដែលពេលស្វែងរក។',
                )}
              </p>
            )}
            {selected.length > 0 && (
              <div className="compare-scroll" tabIndex={0} role="region" aria-label={compareTitle}>
                <table aria-label={compareTitle}>
                  <thead>
                    <tr>
                      <th>{t('Package', 'កញ្ចប់សេវា')}</th>
                      {comparisons.map((p, i) => (
                        <th scope="col" key={selected[i]}>
                          {p ? <a href={packagePath(p.id)}>{title(p)}</a> : t('Unavailable', 'មិនមានសេវា')}
                          <a
                            className="compare-remove"
                            href={toggle(selected[i])}
                            aria-label={remove + ' · ' + (p ? title(p) : i + 1)}
                          >
                            <X size={16} />
                            {remove}
                          </a>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      {
                        label: t('Price', 'តម្លៃ'),
                        value: (p: PackageDetail) => <strong>{money(p.advertised_usd)}</strong>,
                      },
                      {
                        label: t('Shop', 'ហាង'),
                        value: (p: PackageDetail) => (
                          <a href={shopPath(p.shops.id)}>
                            {translated(p.shops.shop_translations, locale)?.name}
                          </a>
                        ),
                      },
                      {
                        label: t('Location', 'ទីតាំង'),
                        value: (p: PackageDetail) => locationName(p.shops, locale),
                      },
                      {
                        label: t('Included services', 'សេវាដែលរួមបញ្ចូល'),
                        value: (p: PackageDetail) => translated(p.package_translations, locale)?.inclusions,
                      },
                    ].map(({ label, value }) => (
                      <tr key={label}>
                        <th scope="row">{label}</th>
                        {comparisons.map((p, i) => (
                          <td key={selected[i]}>{p ? value(p) || '—' : '—'}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
        <div className="summary">
          {result ? (
            <span>
              {result.total} {t(result.total === 1 ? 'result' : 'results', 'លទ្ធផល')}
            </span>
          ) : (
            <span role="alert">{t('Check your filters and price range.', 'សូមពិនិត្យតម្រង និងចន្លោះតម្លៃ។')}</span>
          )}
          {(filters.size > 0 || order) && <a href={reset}>{t('Clear filters', 'សម្អាតតម្រង')}</a>}
        </div>
        {result && (
          <>
            <div className="tiles">
              {items.map((item) => (
                <Listing
                  key={item.id}
                  locale={locale}
                  item={item}
                  compare={
                    services &&
                    (selected.length < 3 || selected.includes(item.id)) && (
                      <a
                        className="compare-choice"
                        href={toggle(item.id)}
                        aria-current={selected.includes(item.id) ? 'true' : undefined}
                      >
                        <GitCompareArrows size={17} aria-hidden />
                        {selected.includes(item.id)
                          ? t('Remove from comparison', 'ដកចេញពីការប្រៀបធៀប')
                          : t('Compare', 'ប្រៀបធៀប')}
                      </a>
                    )
                  }
                  href={services ? packagePath(item.id) : shopPath(item.id)}
                />
              ))}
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
      <PublicHeader locale={locale} path={link(path).slice(locale.length + 1)} />
      <main className="catalog">{content}</main>
    </>
  );
}
