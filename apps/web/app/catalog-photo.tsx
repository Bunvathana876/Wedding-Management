'use client';
import { useState } from 'react';
import { caption, type Locale, type Media } from './catalog-types';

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
    ? item.url + '?auto=format&fit=crop&w=960&q=80'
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
