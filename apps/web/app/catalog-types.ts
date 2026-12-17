export type Locale = 'en' | 'km';
export type Translation = { locale: string; name: string; description: string; inclusions?: string };
export type Category = { id: string; active: boolean; name_en: string; name_km: string };
export type Media = {
  id: string;
  shop_id: string;
  kind: 'PHOTO' | 'VIDEO';
  url: string;
  active: boolean;
  caption_en: string;
  caption_km: string;
};
export type Resource = { id: string; name: string; shop_id: string; active: boolean };
export type Service = {
  id: string;
  shop_id: string;
  active: boolean;
  published: boolean;
  advertised_usd: string;
  package_translations: Translation[];
};
export type Shop = {
  id: string;
  active: boolean;
  published: boolean;
  location: string | null;
  location_km: string | null;
  phone: string | null;
  shop_translations: Translation[];
};
export type ShopSummary = Shop & {
  shop_categories: { category_id: string; categories: Category }[];
  shop_media: Media[];
};
export type ShopDetail = ShopSummary & { packages: Service[] };
export type PackageDetail = Service & { shops: ShopSummary };
export type Catalog = {
  categories: Category[];
  shops: (Shop & { shop_categories: { category_id: string }[] })[];
  resources: Resource[];
  packages: (Service & { package_resources: { resource_id: string }[] })[];
  media: Media[];
};
export type Section = keyof Catalog;
export const translated = (rows: Translation[], locale: Locale) =>
  rows.find((t) => t.locale === locale) ?? rows[0];
export const categoryName = (category: Category, locale: Locale) =>
  locale === 'km' ? category.name_km : category.name_en;
export const caption = (media: Media, locale: Locale) =>
  locale === 'km' ? media.caption_km : media.caption_en;
export const locationName = (shop: Shop, locale: Locale) =>
  locale === 'km' && shop.location_km ? shop.location_km : shop.location;
export function money(value: string) {
  return (
    'USD ' +
    Number(value).toLocaleString('en-US', {
      minimumFractionDigits: Number.isInteger(Number(value)) ? 0 : 2,
      maximumFractionDigits: 2,
    })
  );
}
