'use client';
import { Building2, ImageIcon, Layers3, Package, Pencil, Plus, Search, Users } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import {
  translated,
  categoryName,
  caption,
  money,
  type Locale,
  type Catalog,
  type Section,
} from '../../../catalog-types';
import { CatalogPhoto } from '../../../catalog-photo';

const api = '/api/admin/catalog';
const sections: Section[] = ['categories', 'shops', 'resources', 'packages', 'media'];
const icons = {
  categories: Layers3,
  shops: Building2,
  packages: Package,
  resources: Users,
  media: ImageIcon,
};
const names = {
  en: {
    categories: 'Categories',
    shops: 'Shops',
    resources: 'Resources',
    packages: 'Packages',
    media: 'Media',
  },
  km: {
    categories: 'ប្រភេទ',
    shops: 'ហាង',
    resources: 'ធនធាន',
    packages: 'កញ្ចប់សេវា',
    media: 'រូបភាព និងវីដេអូ',
  },
};
async function request(path = '', options?: RequestInit) {
  const response = await fetch(api + path, { cache: 'no-store', ...options });
  if (!response.ok) throw response.status;
  return response.json();
}
function displayName(item: Catalog[Section][number], locale: Locale) {
  if ('name_en' in item) return categoryName(item, locale);
  if ('shop_translations' in item) return translated(item.shop_translations, locale)?.name;
  if ('package_translations' in item) return translated(item.package_translations, locale)?.name;
  if ('caption_en' in item) return caption(item, locale);
  return item.name;
}
function prepare(form: HTMLFormElement, section: Section) {
  const values = new FormData(form);
  const data: Record<string, unknown> = Object.fromEntries(values);
  data.active = values.has('active');
  if (section === 'shops' || section === 'packages') {
    data.published = values.has('published');
    const key = section === 'shops' ? 'categoryIds' : 'resourceIds';
    data[key] = values.getAll(key);
    if (data.active && data.published && !values.has(key)) throw key;
  }
  const file = values.get('photo');
  delete data.photo;
  if (file instanceof File && file.size) {
    if (file.size > 4 * 1024 * 1024) throw 413;
    if (data.url) throw 'source';
    const body = new FormData();
    body.set('metadata', JSON.stringify(data));
    body.set('photo', file);
    return { body };
  }
  return { body: JSON.stringify(data), headers: { 'Content-Type': 'application/json' } };
}

export default function CatalogAdmin({ locale }: { locale: Locale }) {
  const t = (en: string, km: string) => (locale === 'en' ? en : km);
  const [catalog, setCatalog] = useState<Catalog>();
  const [section, setSection] = useState<Section>('categories');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [access, setAccess] = useState(0);
  function error(code: unknown) {
    if (code === 401 || code === 403) {
      setAccess(code);
      setCatalog(undefined);
      setEditing(false);
      return;
    }
    const messages: Record<string, string> = {
      '400': t('Check all fields, links and selected records.', 'សូមពិនិត្យព័ត៌មាន តំណ និងជម្រើសទាំងអស់។'),
      '409': t(
        'Duplicate name or conflicting edit. Check the list and retry.',
        'មានឈ្មោះស្ទួន ឬការកែប្រែស្របគ្នា។ សូមពិនិត្យបញ្ជីឡើងវិញ។',
      ),
      '413': t('Choose a photo up to 4 MB.', 'សូមជ្រើសរូបភាពទំហំត្រឹម 4 MB។'),
      categoryIds: t('Choose an active category to publish.', 'ជ្រើសប្រភេទសកម្មដើម្បីផ្សព្វផ្សាយ។'),
      resourceIds: t('Choose an active resource to publish.', 'ជ្រើសធនធានសកម្មដើម្បីផ្សព្វផ្សាយ។'),
      source: t('Choose a file or a link.', 'ជ្រើសឯកសារ ឬតំណមួយ។'),
    };
    setMessage(
      messages[String(code)] ??
        t('Could not complete the request. Reload and try again.', 'សំណើមិនបានសម្រេច។ សូមផ្ទុកទំព័រឡើងវិញ។'),
    );
  }
  useEffect(() => {
    request().then(setCatalog).catch(error);
  }, [locale]);
  function open(id = '') {
    setMessage('');
    setSelected(id);
    setEditing(true);
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');
    setBusy(true);
    try {
      const path = '/' + section + (selected ? '/' + selected : '');
      await request(path, { method: selected ? 'PUT' : 'POST', ...prepare(event.currentTarget, section) });
      setEditing(false);
      setQuery('');
      try {
        setCatalog(await request());
      } catch (refreshError) {
        if (refreshError === 401 || refreshError === 403) throw refreshError;
        setCatalog(undefined);
        setMessage(t('Saved. Reload to view the updated catalog.', 'បានរក្សាទុក។ សូមផ្ទុកទំព័រឡើងវិញដើម្បីមើលបញ្ជីថ្មី។'));
        return;
      }
      setMessage(t('Changes saved.', 'បានរក្សាទុកការផ្លាស់ប្ដូរ។'));
    } catch (e) {
      error(e);
    } finally {
      setBusy(false);
    }
  }
  if (access)
    return (
      <main className="catalog">
        <h1>{t('Manage catalog', 'គ្រប់គ្រងបញ្ជីសេវា')}</h1>
        <p role="alert">
          {access === 401
            ? t('Sign in with an administrator account.', 'សូមចូលដោយប្រើគណនីអ្នកគ្រប់គ្រង។')
            : t('Only administrators can manage the catalog.', 'មានតែអ្នកគ្រប់គ្រងប៉ុណ្ណោះដែលអាចគ្រប់គ្រងបញ្ជីនេះ។')}
        </p>
        <a href={'/' + locale}>{t('My workspace', 'គម្រោងរបស់ខ្ញុំ')}</a>
      </main>
    );
  if (!catalog)
    return (
      <main className="catalog" role="status">
        {message || t('Loading…', 'កំពុងផ្ទុក…')}
      </main>
    );

  const shopName = (id: string) =>
    translated(catalog.shops.find((s) => s.id === id)?.shop_translations ?? [], locale)?.name;
  const term = query.trim().toLowerCase();
  const records = catalog[section].filter((item) => {
    const parent = 'shop_id' in item ? shopName(item.shop_id) : '';
    return [displayName(item, 'en'), displayName(item, 'km'), parent].some((text) =>
      text?.toLowerCase().includes(term),
    );
  });
  const RecordIcon = icons[section];
  function status(item: Catalog[Section][number]) {
    if (!item.active) return <span className="unavailable">{t('Inactive', 'អសកម្ម')}</span>;
    if ('published' in item && !item.published)
      return <span className="unavailable">{t('Draft', 'សេចក្ដីព្រាង')}</span>;
    const shop =
      'shop_id' in item
        ? catalog!.shops.find((s) => s.id === item.shop_id)
        : 'shop_categories' in item
          ? item
          : null;
    if (
      shop &&
      section !== 'resources' &&
      (!shop.active ||
        !shop.published ||
        !shop.shop_categories.some((link) =>
          catalog!.categories.some((c) => c.id === link.category_id && c.active),
        ))
    )
      return <span className="unavailable">{t('Shop hidden', 'ហាងត្រូវបានលាក់')}</span>;
    if (
      'package_resources' in item &&
      !item.package_resources.some((link) =>
        catalog!.resources.some((r) => r.active && r.id === link.resource_id),
      )
    )
      return <span className="unavailable">{t('No active resource', 'គ្មានធនធានសកម្ម')}</span>;
    return <span>{'published' in item ? t('Published', 'បានផ្សព្វផ្សាយ') : t('Active', 'សកម្ម')}</span>;
  }
  return (
    <main className="catalog manager">
      <h1>{t('Manage catalog', 'គ្រប់គ្រងបញ្ជីសេវា')}</h1>
      <nav className="sections">
        {sections.map((key) => {
          const Icon = icons[key];
          return (
            <button
              key={key}
              aria-pressed={key === section}
              disabled={busy}
              onClick={() => {
                setSection(key);
                setQuery('');
                setEditing(false);
                setMessage('');
              }}
            >
              <Icon size={17} /> {names[locale][key]}
            </button>
          );
        })}
      </nav>
      {editing ? (
        <RecordForm
          key={section + selected}
          {...{ locale, section, catalog, selected, busy, save }}
          cancel={() => {
            setEditing(false);
            setMessage('');
          }}
        />
      ) : (
        <>
          <div className="summary">
            <h2>
              {names[locale][section]} ({records.length})
            </h2>
            <label className="record-search">
              <Search size={17} />
              <input
                type="search"
                aria-label={t('Search records', 'ស្វែងរកទិន្នន័យ')}
                placeholder={t('Search records', 'ស្វែងរកទិន្នន័យ')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <button disabled={busy} onClick={() => open()}>
              <Plus size={18} />
              {t('Add new', 'បន្ថែមថ្មី')}
            </button>
          </div>
          {!records.length && (
            <div className="empty">
              {term ? t('No matching records.', 'រកមិនឃើញទិន្នន័យ។') : t('No records yet.', 'មិនទាន់មានទិន្នន័យទេ។')}
            </div>
          )}
          {records.map((item) => (
            <div className="admin-row" key={item.id}>
              <div>
                <RecordIcon aria-hidden />
                <strong>{displayName(item, locale)}</strong>
                {'shop_id' in item && (
                  <div>
                    {shopName(item.shop_id)} {'advertised_usd' in item && ' · ' + money(item.advertised_usd)}
                  </div>
                )}
                {'location' in item && <div>{(locale === 'km' && item.location_km) || item.location}</div>}
              </div>
              {status(item)}
              <button className="secondary" disabled={busy} onClick={() => open(item.id)}>
                <Pencil size={16} /> {t('Edit', 'កែសម្រួល')}
              </button>
            </div>
          ))}
        </>
      )}
      <p className="feedback" role="status">
        {message}
      </p>
    </main>
  );
}

type Props = {
  locale: Locale;
  section: Section;
  catalog: Catalog;
  selected: string;
  busy: boolean;
  save: (event: FormEvent<HTMLFormElement>) => void;
  cancel: () => void;
};
function RecordForm({ locale, section, catalog, selected, busy, save, cancel }: Props) {
  const t = (en: string, km: string) => (locale === 'en' ? en : km);
  const item = catalog[section].find((i) => i.id === selected);
  const media = item && 'kind' in item ? item : undefined;
  const shop = item && 'shop_translations' in item ? item : undefined;
  const service = item && 'package_translations' in item ? item : undefined;
  const [owner, setOwner] = useState(item && 'shop_id' in item ? item.shop_id : (catalog.shops[0]?.id ?? ''));
  const [kind, setKind] = useState<string>(media?.kind ?? 'PHOTO');
  const resources = catalog.resources.filter((r) => r.shop_id === owner && r.active);
  const categories = catalog.categories.filter((c) => c.active);
  const ownsShop = ['resources', 'packages', 'media'].includes(section);
  const stored = media?.kind === 'PHOTO' && !media.url;
  const bilingual = section !== 'resources';
  const publishable = section === 'shops' || section === 'packages';
  const form = useRef<HTMLFormElement>(null);
  useLayoutEffect(() => {
    form.current?.querySelector<HTMLElement>('input:enabled:not([type=hidden]), select:enabled')?.focus();
  }, []);
  return (
    <form ref={form} className="editor" onSubmit={save}>
      <fieldset disabled={busy}>
        <legend>
          {selected ? t('Edit', 'កែសម្រួល') : t('Add new', 'បន្ថែមថ្មី')} · {names[locale][section]}
        </legend>
        {ownsShop && (
          <label>
            {t('Shop', 'ហាង')}
            {selected && <input type="hidden" name="shop_id" value={owner} />}
            <select
              name="shop_id"
              disabled={!!selected}
              required
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
            >
              {!catalog.shops.length && (
                <option value="">{t('Create a shop first', 'សូមបង្កើតហាងជាមុន')}</option>
              )}
              {catalog.shops.map((s) => (
                <option key={s.id} value={s.id}>
                  {translated(s.shop_translations, locale)?.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {section === 'resources' && (
          <label>
            {t('Resource name', 'ឈ្មោះធនធាន')}
            <input
              name="name"
              required
              maxLength={160}
              defaultValue={item && 'name' in item ? item.name : ''}
              placeholder={t('Team, room or equipment', 'ក្រុម បន្ទប់ ឬឧបករណ៍')}
            />
          </label>
        )}
        {bilingual && (
          <div className="language-fields">
            {(['en', 'km'] as const).map((lang) => {
              const tr = (shop?.shop_translations ?? service?.package_translations)?.find(
                (row) => row.locale === lang,
              );
              const label = lang === 'en' ? t('English', 'អង់គ្លេស') : t('Khmer', 'ខ្មែរ');
              const name = item && 'name_en' in item ? categoryName(item, lang) : tr?.name;
              return (
                <div key={lang}>
                  {section === 'media' ? (
                    <label>
                      {t('Caption', 'ចំណងជើង')} · {label}
                      <input
                        lang={lang}
                        name={'caption_' + lang}
                        required
                        maxLength={160}
                        defaultValue={media ? caption(media, lang) : ''}
                      />
                    </label>
                  ) : (
                    <label>
                      {t('Name', 'ឈ្មោះ')} · {label}
                      <input lang={lang} name={'name_' + lang} required maxLength={160} defaultValue={name} />
                    </label>
                  )}
                  {publishable && (
                    <label>
                      {t('Description', 'ការពិពណ៌នា')} · {label}
                      <textarea
                        lang={lang}
                        name={'description_' + lang}
                        required
                        maxLength={4000}
                        defaultValue={tr?.description}
                      />
                    </label>
                  )}
                  {section === 'packages' && (
                    <label>
                      {t('Included services', 'សេវាដែលរួមបញ្ចូល')} · {label}
                      <textarea
                        lang={lang}
                        name={'inclusions_' + lang}
                        required
                        maxLength={4000}
                        defaultValue={tr?.inclusions}
                      />
                    </label>
                  )}
                  {section === 'shops' && (
                    <label>
                      {t('Location', 'ទីតាំង')} · {label}
                      <input
                        lang={lang}
                        name={lang === 'en' ? 'location' : 'location_km'}
                        required
                        maxLength={160}
                        defaultValue={(lang === 'en' ? shop?.location : shop?.location_km) ?? ''}
                      />
                    </label>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {section === 'shops' && (
          <>
            <label>
              {t('Phone', 'លេខទូរស័ព្ទ')}
              <input name="phone" type="tel" required maxLength={48} defaultValue={shop?.phone ?? ''} />
            </label>
            <h3>{t('Shop categories', 'ប្រភេទហាង')}</h3>
            {!categories.length && (
              <p>{t('Add an active category before publishing.', 'បន្ថែមប្រភេទសកម្មមុនពេលផ្សព្វផ្សាយ។')}</p>
            )}
            <div className="choices">
              {categories.map((c) => (
                <label key={c.id}>
                  <input
                    type="checkbox"
                    name="categoryIds"
                    value={c.id}
                    defaultChecked={shop?.shop_categories.some((link) => link.category_id === c.id)}
                  />
                  {categoryName(c, locale)}
                </label>
              ))}
            </div>
          </>
        )}
        {section === 'packages' && (
          <>
            <label>
              {t('Advertised price (USD)', 'តម្លៃផ្សព្វផ្សាយ (USD)')}
              <input
                name="advertised_usd"
                type="number"
                min="0"
                max="9999999999.99"
                step=".01"
                required
                defaultValue={service?.advertised_usd}
              />
            </label>
            <h3>{t('Eligible resources', 'ធនធានដែលអាចប្រើបាន')}</h3>
            {!resources.length && (
              <p>
                {t(
                  'Add an active resource for this shop before publishing.',
                  'បន្ថែមធនធានសកម្មសម្រាប់ហាងនេះមុនពេលផ្សព្វផ្សាយ។',
                )}
              </p>
            )}
            <div className="choices">
              {resources.map((r) => (
                <label key={r.id}>
                  <input
                    name="resourceIds"
                    type="checkbox"
                    value={r.id}
                    defaultChecked={service?.package_resources.some((link) => link.resource_id === r.id)}
                  />
                  {r.name}
                </label>
              ))}
            </div>
          </>
        )}
        {section === 'media' && (
          <>
            <label>
              {t('Media type', 'ប្រភេទមេឌៀ')}
              <select name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="PHOTO">{t('Photo', 'រូបភាព')}</option>
                <option value="VIDEO">{t('Video', 'វីដេអូ')}</option>
              </select>
            </label>
            {kind === 'PHOTO' && (
              <>
                {media?.kind === 'PHOTO' && <CatalogPhoto locale={locale} item={media} admin />}
                <label>
                  {t('Photo file · JPEG, PNG or WebP up to 4 MB', 'រូបភាព JPEG, PNG ឬ WebP រហូតដល់ 4 MB')}
                  <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" />
                </label>
                {stored && (
                  <small>
                    {t(
                      'Leave both sources empty to keep the current photo.',
                      'ទុកជម្រើសទាំងពីរឱ្យទទេ ដើម្បីរក្សារូបភាពដើម។',
                    )}
                  </small>
                )}
              </>
            )}
            <label key={kind}>
              {kind === 'VIDEO'
                ? t('YouTube link', 'តំណ YouTube')
                : t('Or use an Unsplash image link', 'ឬប្រើតំណរូបភាព Unsplash')}
              <input
                name="url"
                type="url"
                maxLength={2048}
                required={kind === 'VIDEO'}
                placeholder={
                  kind === 'VIDEO'
                    ? 'https://www.youtube.com/watch?v=…'
                    : 'https://images.unsplash.com/photo-…'
                }
                defaultValue={media?.kind === kind ? media.url : ''}
              />
            </label>
          </>
        )}
        <div className="choices flags">
          <label>
            <input name="active" type="checkbox" defaultChecked={item?.active ?? true} />
            {t('Active', 'សកម្ម')}
          </label>
          {publishable && (
            <label>
              <input
                name="published"
                type="checkbox"
                defaultChecked={item && 'published' in item ? item.published : false}
              />
              {t('Published', 'បានផ្សព្វផ្សាយ')}
            </label>
          )}
        </div>
        <div className="actions">
          <button type="submit" disabled={ownsShop && !owner}>
            {t('Save changes', 'រក្សាទុក')}
          </button>
          <button type="button" className="secondary" onClick={cancel}>
            {t('Cancel', 'បោះបង់')}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
