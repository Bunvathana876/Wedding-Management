'use client';
import { useState } from 'react';
import { caption, type Locale, type Media } from './catalog-types';

// Local copies of the three catalog seed URLs support an offline demonstration.
const localPhotos: Record<string, string> = {
  'https://images.unsplash.com/photo-1519225421980-715cb0215aed': '/wedding/reception.webp',
  'https://images.unsplash.com/photo-1523438885200-e635ba2c371e': '/wedding/garden.webp',
  'https://images.unsplash.com/photo-1519741497674-611481863552': '/wedding/bouquet.webp',
};
export function CatalogPhoto({
  item,
  locale,
  admin = false,
}: {
  item?: Media;
  locale: Locale;
  admin?: boolean;
}) {
  const [failed, setFailed] = useState('');
  const src = item?.url
    ? (localPhotos[item.url] ?? item.url + '?auto=format&fit=crop&w=960&q=80')
    : (admin ? '/api/admin/catalog/photos/' : '/api/catalog/photos/') + item?.id;
  if (!item || failed === src)
    return (
      <div className="cover blank-cover" aria-hidden="true">
        <span className="rings" />
      </div>
    );
  return (
    <img
      className="cover"
      loading="lazy"
      alt={caption(item, locale)}
      src={src}
      onError={() => setFailed(src)}
    />
  );
}
