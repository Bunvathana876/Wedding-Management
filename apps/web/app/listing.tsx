import { ArrowRight, ArrowUpRight, CalendarCheck, MapPin } from 'lucide-react';
import { bookingLabels } from './booking/labels';
import { CatalogPhoto } from './catalog-photo';
import {
  translated,
  categoryName,
  locationName,
  money,
  type Locale,
  type PackageDetail,
  type Service,
  type ShopDetail,
} from './catalog-types';

type PackageProps = { item: Service; locale: Locale };

export function BookingLink({ item, locale }: PackageProps) {
  return (
    <a
      className="booking-button"
      href={'/' + locale + '/bookings?package=' + encodeURIComponent(item.id)}
      aria-describedby={'package-' + item.id}
    >
      <CalendarCheck size={18} aria-hidden />
      {bookingLabels[locale].request}
    </a>
  );
}

export function PackageActions({ item, locale }: PackageProps) {
  return (
    <div className="listing-foot">
      <strong>{money(item.advertised_usd)}</strong>
      <BookingLink item={item} locale={locale} />
    </div>
  );
}

export function Listing({
  item,
  locale,
  href,
  compare,
}: {
  item: ShopDetail | PackageDetail;
  locale: Locale;
  href: string;
  compare?: React.ReactNode;
}) {
  const service = 'shops' in item;
  const shop = service ? item.shops : item;
  const shopName = translated(shop.shop_translations, locale)?.name;
  const preview = !service && item.packages[0];
  const title = service ? translated(item.package_translations, locale)?.name : shopName;
  const location = locationName(shop, locale);
  return (
    <article className="listing">
      <CatalogPhoto item={shop.shop_media[0]} locale={locale} />
      <div className="category-line">
        {shop.shop_categories.map((x) => categoryName(x.categories, locale)).join(' · ')}
      </div>
      {service ? (
        <h2 id={'package-' + item.id}>
          <a className="listing-link" href={href}>
            {title} <ArrowUpRight size={18} aria-hidden />
          </a>
        </h2>
      ) : (
        <h2 id={'shop-' + item.id}>{title}</h2>
      )}
      <span className="location">
        {location && <MapPin size={15} aria-hidden />}
        {[service && shopName, location].filter(Boolean).join(' · ')}
      </span>
      {service ? (
        <PackageActions item={item} locale={locale} />
      ) : (
        <div className="listing-foot">
          {preview && (
            <span>
              {locale === 'en' ? 'From ' : 'ចាប់ពី '}
              <strong>{money(preview.advertised_usd)}</strong>
            </span>
          )}
          <a className="listing-link shop-link" href={href} aria-describedby={'shop-' + item.id}>
            {preview
              ? locale === 'en'
                ? 'View packages'
                : 'មើលកញ្ចប់សេវា'
              : locale === 'en'
                ? 'View shop'
                : 'មើលហាង'}
            <ArrowRight size={17} aria-hidden />
          </a>
        </div>
      )}
      {compare}
    </article>
  );
}
