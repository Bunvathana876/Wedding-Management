import { PrintReport } from '../ui/print-report';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarClock, Mail, Heart, Phone, RefreshCw, Search, Users } from 'lucide-react';
import { BackLink, Notice } from '../ui/primitives';
import { money, type Locale } from '../catalog-types';
import { copy } from '../copy';
import { labels } from '../planning/labels';
import { api, ApiError, numberLabel } from '../planning/model';
import { bookingLabels } from './labels';
import {
  closed,
  hasCancellation,
  interval,
  isPending,
  live,
  message,
  nameOf,
  pendingStatuses,
  stamp,
  type Blocks,
  type Booking,
  type Submit,
} from './model';
import { Cancellations } from './cancellations';
import { RequestForm } from './request';
import { BlockEditor, Review } from './admin';
import { BookingStatus, useCustomerBookingUpdates } from './status';

type CustomerTab = 'active' | 'pending' | 'history';
export type BookingPage = { admin: boolean; packageId?: string; view?: CustomerTab };
type Tab = CustomerTab | 'blocks' | 'cancellations';
function matchesTab(row: Booking, tab: Tab) {
  if (tab === 'pending') return isPending(row);
  if (tab === 'cancellations') return hasCancellation(row);
  return (tab === 'active' ? live : closed).some((s) => s === row.status);
}

function BookingCard({
  row,
  locale,
  admin,
  submit,
  busy,
}: {
  row: Booking;
  locale: Locale;
  admin: boolean;
  submit: Submit;
  busy: boolean;
}) {
  const t = bookingLabels[locale];
  const offered = row.status === 'OFFERED';
  const pending = row.status === 'REQUESTED' || row.status === 'VERIFYING';
  const confirmed = row.status === 'CONFIRMED' || row.status === 'COMPLETED';
  const path = 'bookings/' + row.id + '/';
  return (
    <article id={'booking-' + row.id} tabIndex={-1} className="sheet booking-card" data-state={row.status}>
      <section>
        <div className="booking-line">
          <span className="small-label">{nameOf(row.shop, locale)}</span>
          <BookingStatus row={row} locale={locale} />
        </div>
        <h2>{nameOf(row.service, locale)}</h2>
        <p className="booking-time">
          <CalendarClock size={18} /> {interval(row.startsAt, row.endsAt, locale)}
        </p>
        <p className="booking-info">
          <Heart size={16} aria-hidden />
          <span>
            {row.event}
            {row.location && ' · ' + row.location}
          </span>
        </p>
        {row.customerEmail && (
          <p className="booking-info">
            <Mail size={16} aria-hidden />
            <span>
              {copy[locale].email} · <span data-private>{row.customerEmail}</span>
            </span>
          </p>
        )}
        {row.phone && (
          <p className="booking-info">
            <Phone size={16} aria-hidden />
            <span>
              {nameOf(row.shop, locale)} · <a href={'tel:' + row.phone}>{row.phone}</a>
            </span>
          </p>
        )}
        {row.resource && (
          <p className="booking-info">
            <Users size={16} aria-hidden />
            <span>
              {t.team} · {row.resource}
            </span>
          </p>
        )}
        {row.reason && (
          <p>
            {t.reason} · {row.reason}
          </p>
        )}
        <details className="booking-history">
          <summary>{t.timeline}</summary>
          <ol>
            {row.history.map((item, i) => (
              <li key={i}>
                {t[item.status]} <span className="meta">{stamp(item.at, locale)}</span>
              </li>
            ))}
          </ol>
          <span className="meta">
            {t.reference} · {row.id}
          </span>
        </details>
      </section>
      <section className="booking-price">
        <div className="meta">
          {confirmed || row.confirmedAt ? t.agreed : row.agreedUsd !== null ? t.quoted : t.listed}
        </div>
        <strong>{money(row.agreedUsd ?? row.advertisedUsd)}</strong>
        {confirmed && <PrintReport locale={locale} title={locale === 'en' ? 'Booking confirmation' : 'លិខិតបញ្ជាក់ការកក់'}
          summary={t.reference + ' · ' + row.id + ' · ' + interval(row.startsAt, row.endsAt, locale)}
          headings={[locale === 'en' ? 'Service' : 'សេវា', t.agreed]}
          rows={[[nameOf(row.shop, locale) + ' · ' + nameOf(row.service, locale), money(row.agreedUsd ?? row.advertisedUsd)]]} />}
        {offered && row.offerExpiresAt && (
          <p>
            {t.deadline} <time dateTime={row.offerExpiresAt}>{stamp(row.offerExpiresAt, locale)}</time>
          </p>
        )}
        {admin ? (
          !hasCancellation(row) && <Review {...{ row, locale, busy, submit }} />
        ) : (
          <>
            {pending && <p className="meta">{row.status === 'REQUESTED' ? t.awaitingAdmin : t.waiting}</p>}
            {offered && row.slotOccupied && <p className="meta">{t.retrySlot}</p>}
            {offered && !row.slotOccupied && (
              <>
                <p className="offer-note">{t.offerNote}</p>
                <button disabled={busy} onClick={() => submit(path + 'accept', {}, t.confirmed)}>
                  {t.accept}
                </button>
              </>
            )}
            {row.status === 'CONFIRMED' && !hasCancellation(row) && <p>{t.accepted}</p>}
            {(pending || offered) && (
              <button
                className="plain"
                disabled={busy}
                onClick={() => {
                  if (confirm(t.cancelPrompt)) void submit(path + 'cancel', {}, t.cancelled);
                }}
              >
                {t.cancel}
              </button>
            )}
          </>
        )}
        <Cancellations {...{ row, admin, locale, busy, submit }} />
      </section>
    </article>
  );
}

export function BookingDesk({ locale, page }: { locale: Locale; page: BookingPage }) {
  const router = useRouter();
  const t = bookingLabels[locale],
    admin = page.admin;
  const [rows, setRows] = useState<Booking[]>();
  const [blocks, setBlocks] = useState<Blocks>();
  const [adminTab, setAdminTab] = useState<Tab>('active');
  const tab = admin ? adminTab : (page.view ?? 'active');
  const focused = useRef(false);
  const [filter, setFilter] = useState('');
  const [search, setSearch] = useState('');
  const [soonest, setSoonest] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const updateError = useCustomerBookingUpdates(locale, setRows, !admin && tab === 'pending' && !busy);
  useEffect(() => {
    if (tab !== 'pending' || !rows || focused.current) return;
    focused.current = true;
    const target = rows.find((row) => window.location.hash === '#booking-' + row.id);
    if (target) document.getElementById('booking-' + target.id)?.focus();
  }, [rows, tab]);
  function openCustomerTab(view: CustomerTab) {
    router.replace('/' + locale + '/bookings' + (view === 'active' ? '' : '?view=' + view), {
      scroll: false,
    });
  }
  const reload = useCallback(async () => {
    if (adminTab === 'blocks' && admin) setBlocks(await api<Blocks>('admin/bookings/blocks'));
    else setRows(await api<Booking[]>(admin ? 'admin/bookings' : 'bookings'));
  }, [admin, adminTab]);
  const refresh = useCallback(async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await reload();
    } catch (e) {
      setError(message(e, locale));
    } finally {
      setBusy(false);
    }
  }, [reload, locale]);
  useEffect(() => {
    if (!page.packageId) void refresh();
  }, [refresh, page.packageId]);
  useEffect(() => {
    if (!rows || (tab !== 'active' && tab !== 'pending') || busy) return;
    const deadlines = rows
      .flatMap((row) => {
        if (row.status === 'OFFERED' && row.offerExpiresAt) return [Date.parse(row.offerExpiresAt)];
        if (row.status === 'REQUESTED' || row.status === 'VERIFYING') return [Date.parse(row.startsAt)];
        if (admin && row.status === 'CONFIRMED' && Date.parse(row.endsAt) > Date.now())
          return [Date.parse(row.endsAt)];
        return [];
      })
      .map((time) => time - Date.now())
      .filter((delay) => delay < 2147483000);
    if (!deadlines.length) return;
    const timer = setTimeout(() => void refresh(), Math.max(5000, Math.min(...deadlines) + 500));
    return () => clearTimeout(timer);
  }, [admin, rows, tab, busy, refresh]);

  const submit: Submit = async (path, data, success, method) => {
    if (busy) return false;
    setBusy(true);
    setError('');
    setNotice('');
    let saved = false;
    try {
      if (method === 'DELETE') await api(path, 'DELETE');
      else await api(path, 'POST', data);
      saved = true;
      await reload();
      setNotice(success);
      setFilter('');
      setSearch('');
      if (tab === 'pending' && path.endsWith('/accept')) openCustomerTab('active');
    } catch (e) {
      setError(saved ? t.savedRefresh : message(e, locale));
      if (e instanceof ApiError && e.status === 409) await reload().catch(() => {});
    } finally {
      setBusy(false);
      window.scrollTo({
        top: 0,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    }
    return saved;
  };
  const selected = tab === 'history' ? closed : tab === 'pending' ? pendingStatuses : live;
  const en = locale === 'en';
  const term = search.trim().toLowerCase();
  const visible = rows?.filter((row) => {
    if (!matchesTab(row, tab) || (filter && row.status !== filter)) return false;
    if (!term) return true;
    return [
      row.id,
      row.event,
      row.location,
      row.resource,
      row.customerEmail,
      ...row.service.map((s) => s.name),
      ...row.shop.map((s) => s.name),
    ].some((value) => value?.toLowerCase().includes(term));
  });
  if (soonest) visible?.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const tabs: Tab[] = admin
    ? ['active', 'cancellations', 'history', 'blocks']
    : ['active', 'pending', 'history'];
  return (
    <main className="planning bookings">
      <BackLink href={'/' + locale + (page.packageId ? '/bookings' : '')}>
        {page.packageId ? t.mine : t.home}
      </BackLink>
      <div className="booking-line booking-heading">
        <h1>{page.packageId ? t.request : admin ? t.queue : t.mine}</h1>
        {!admin && !page.packageId && (
          <a className="booking-button" href={'/' + locale + '/catalog?view=packages'}>
            {t.book} →
          </a>
        )}
      </div>
      {page.packageId ? (
        <RequestForm packageId={page.packageId} locale={locale} />
      ) : (
        <>
          <p className="meta">
            {tab === 'cancellations'
              ? t.reviewCancellation
              : admin
                ? t.review
                : tab === 'pending'
                  ? t.note
                  : t.pay}{' '}
            {labels[locale].timeZone}
          </p>
          <div className="booking-line booking-tools">
            <div className="project-filters">
              {tabs.map((key) => (
                <button
                  key={key}
                  disabled={busy}
                  aria-pressed={tab === key}
                  onClick={() => {
                    setFilter('');
                    setSearch('');
                    setSoonest(false);
                    if (admin) setAdminTab(key);
                    else if (key !== 'blocks' && key !== 'cancellations') {
                      openCustomerTab(key);
                      void refresh();
                    }
                  }}
                >
                  {t[key]}{' '}
                  {key !== 'blocks' && rows && (
                    <span>{numberLabel(rows.filter((row) => matchesTab(row, key)).length, locale)}</span>
                  )}
                </button>
              ))}
            </div>
            <button className="plain" disabled={busy} onClick={refresh}>
              <RefreshCw size={16} /> {t.refresh}
            </button>
            {tab !== 'blocks' && !!rows?.length && (
              <div className="booking-line booking-search">
                <label>
                  <Search size={18} />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    aria-label={en ? 'Search bookings' : 'ស្វែងរកការកក់'}
                    placeholder={
                      admin
                        ? en
                          ? 'Service, shop, event or email'
                          : 'សេវា ហាង កម្មវិធី ឬអ៊ីមែល'
                        : en
                          ? 'Service, shop or event'
                          : 'សេវា ហាង ឬកម្មវិធី'
                    }
                  />
                </label>
                {tab !== 'cancellations' && (
                  <select aria-label={t.all} value={filter} onChange={(e) => setFilter(e.target.value)}>
                    <option value="">{t.all}</option>
                    {selected.map((status) => (
                      <option key={status} value={status}>
                        {t[status]}
                      </option>
                    ))}
                  </select>
                )}
                <select
                  aria-label={en ? 'Booking order' : 'លំដាប់ការកក់'}
                  value={soonest ? 'time' : ''}
                  onChange={(e) => setSoonest(e.target.value === 'time')}
                >
                  <option value="">{en ? 'Default order' : 'លំដាប់ដើម'}</option>
                  <option value="time">{en ? 'Earliest service first' : 'ពេលចាប់ផ្តើមមុនគេ'}</option>
                </select>
              </div>
            )}
          </div>
          {tab !== 'blocks' && visible && (term || filter) && (
            <div className="booking-line booking-results">
              <span role="status">
                {en ? 'Matching bookings' : 'ការកក់ដែលត្រូវគ្នា'} · {numberLabel(visible.length, locale)}
              </span>
              <button
                className="plain"
                onClick={() => {
                  setSearch('');
                  setFilter('');
                }}
              >
                {en ? 'Clear filters' : 'សម្អាតតម្រង'}
              </button>
            </div>
          )}
          {notice && <Notice className="booking-notice">{notice}</Notice>}
          {(error || updateError) && (
            <Notice error className="booking-notice">
              {error || updateError}
            </Notice>
          )}
          {busy && <p role="status">{copy[locale].loading}</p>}
          {tab === 'blocks' ? (
            blocks && <BlockEditor {...{ blocks, locale, busy, submit }} />
          ) : !rows?.length && rows && !admin && tab !== 'pending' ? (
            <section className="sheet booking-empty">
              <span className="rings" aria-hidden />
              <h2>{t.emptyTitle}</h2>
              <p>{t.emptyBody}</p>
            </section>
          ) : visible?.length === 0 ? (
            <p>{tab === 'pending' && !filter && !term ? t.noPending : t.empty}</p>
          ) : (
            visible?.map((row) => (
              <BookingCard key={row.id + row.status} {...{ row, locale, busy, submit, admin }} />
            ))
          )}
        </>
      )}
    </main>
  );
}
