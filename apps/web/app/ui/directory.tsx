'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, SlidersHorizontal, X } from 'lucide-react';
import { caption, type Locale, type Media } from '../catalog-types';
import { CatalogPhoto } from '../catalog-photo';

// Sorting is scoped to the server's current page. Searching starts at page one.
export function OrderSelect({
  locale,
  order,
  paginated,
}: {
  locale: Locale;
  order: string;
  paginated: boolean;
}) {
  const en = locale === 'en';
  return (
    <label className="sort">
      {paginated ? (en ? 'Sort this page' : 'តម្រៀបទំព័រនេះ') : en ? 'Sort by' : 'តម្រៀបតាម'}
      <select
        name="order"
        defaultValue={order}
        onChange={(event) => {
          const location = new URL(window.location.href);
          const form = event.currentTarget.form;
          if (!form || !form.reportValidity()) return;
          for (const [key, value] of new FormData(form)) {
            const next = String(value).trim();
            if (key !== 'order' && (location.searchParams.get(key) ?? '') !== next)
              location.searchParams.delete('page');
            if (next) location.searchParams.set(key, next);
            else location.searchParams.delete(key);
          }
          window.location.assign(location.href);
        }}
      >
        <option value="">{en ? 'Default order' : 'លំដាប់ដើម'}</option>
        <option value="name">{en ? 'Name' : 'ឈ្មោះ'}</option>
        <option value="low">{en ? 'Lowest price' : 'តម្លៃទាបបំផុត'}</option>
        <option value="high">{en ? 'Highest price' : 'តម្លៃខ្ពស់បំផុត'}</option>
      </select>
    </label>
  );
}

export function FilterDrawer({
  locale,
  children,
  active,
}: {
  locale: Locale;
  children: ReactNode;
  active: number;
}) {
  const [mobile, setMobile] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const title = locale === 'en' ? 'Filters' : 'តម្រង';
  useEffect(() => {
    const screen = window.matchMedia('(max-width: 1100px)');
    function sync() {
      setMobile(screen.matches);
    }
    sync();
    screen.addEventListener('change', sync);
    return () => screen.removeEventListener('change', sync);
  }, []);
  if (!mobile) return <div className="refine">{children}</div>;
  return (
    <>
      <button type="button" className="drawer-trigger" onClick={() => ref.current?.showModal()}>
        <SlidersHorizontal size={17} /> {title}
        {active ? ' (' + active + ')' : ''}
      </button>
      <dialog
        className="filter-drawer"
        ref={ref}
        aria-label={title}
        onClose={(event) => {
          // Closing without applying restores the last submitted filters.
          for (const input of event.currentTarget.querySelectorAll('input')) input.value = input.defaultValue;
          for (const select of event.currentTarget.querySelectorAll('select')) {
            select.selectedIndex = Math.max(
              0,
              [...select.options].findIndex((option) => option.defaultSelected),
            );
          }
        }}
      >
        <div className="section-top">
          <h2>{title}</h2>
          <button
            type="button"
            aria-label={locale === 'en' ? 'Close' : 'បិទ'}
            onClick={() => ref.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        <div className="refine">{children}</div>
        <button type="submit">{locale === 'en' ? 'Apply filters' : 'អនុវត្តតម្រង'}</button>
      </dialog>
    </>
  );
}

export function Gallery({ locale, photos }: { locale: Locale; photos: Media[] }) {
  const [index, setIndex] = useState(0);
  const ref = useRef<HTMLDialogElement>(null);
  const en = locale === 'en';
  const controls = photos.length > 1 && (
    <>
      <button
        type="button"
        aria-label={en ? 'Previous photo' : 'រូបថតមុន'}
        onClick={() => setIndex((index + photos.length - 1) % photos.length)}
      >
        <ChevronLeft />
      </button>
      <span aria-live="polite">
        {index + 1} / {photos.length}
      </span>
      <button
        type="button"
        aria-label={en ? 'Next photo' : 'រូបថតបន្ទាប់'}
        onClick={() => setIndex((index + 1) % photos.length)}
      >
        <ChevronRight />
      </button>
    </>
  );
  return (
    <div className="portfolio">
      <button
        className="expand-image"
        aria-label={en ? 'Enlarge photo' : 'ពង្រីករូបថត'}
        onClick={() => ref.current?.showModal()}
      >
        <CatalogPhoto locale={locale} item={photos[index]} />
      </button>
      <div>{controls}</div>
      <dialog ref={ref} aria-label={caption(photos[index], locale)}>
        <div>
          <button aria-label={en ? 'Close' : 'បិទ'} onClick={() => ref.current?.close()}>
            <X />
          </button>
        </div>
        <CatalogPhoto locale={locale} item={photos[index]} />
        <p>{caption(photos[index], locale)}</p>
        <div>{controls}</div>
      </dialog>
    </div>
  );
}
