import { useCallback, useEffect, useState } from 'react';
import { money, type Locale } from '../catalog-types';
import { copy } from '../copy';
import { labels } from '../planning/labels';
import { api, ApiError, numberLabel } from '../planning/model';
import { bookingLabels } from './labels';
import {
  closed,
  interval,
  live,
  message,
  nameOf,
  stamp,
  type Blocks,
  type Booking,
  type Submit,
} from './model';
import { Cancellations } from './cancellations';
import { RequestForm } from './request';
import { BlockEditor, Review } from './admin';

export type BookingPage = { admin: boolean; packageId?: string };
type Tab = 'active' | 'history' | 'blocks' | 'cancellations';
const hasCancellation = (row: Booking) => row.cancellations.some((c) => c.decision === null);
function matchesTab(row: Booking, tab: Tab) {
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
    <article className="sheet booking-card">
      <section>
        <div className="booking-line">
          <span className="small-label">{nameOf(row.shop, locale)}</span>
          <span className={'booking-status ' + row.status}>
            {row.slotOccupied ? t.occupied : t[row.status]}
          </span>
        </div>
        <h2>{nameOf(row.service, locale)}</h2>
        <p className="booking-time">{interval(row.startsAt, row.endsAt, locale)}</p>
        <p>
          {row.event}
          {row.location && ' · ' + row.location}
        </p>
        {row.customerEmail && (
          <p>
            {copy[locale].email} · {row.customerEmail}
          </p>
        )}
        {row.phone && (
          <p>
            {nameOf(row.shop, locale)} · <a href={'tel:' + row.phone}>{row.phone}</a>
          </p>
        )}
        {row.resource && (
          <p>
            {t.team} · {row.resource}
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
        {offered && row.offerExpiresAt && (
          <p>
            {t.deadline} <time dateTime={row.offerExpiresAt}>{stamp(row.offerExpiresAt, locale)}</time>
          </p>
        )}
        {admin ? (
          !hasCancellation(row) && <Review {...{ row, locale, busy, submit }} />
        ) : (
          <>
            {pending && <p className="meta">{t.waiting}</p>}
            {offered && row.slotOccupied && <p className="meta">{t.retrySlot}</p>}
            {offered && !row.slotOccupied && (
              <>
                <p className="meta">{t.pending}</p>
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
  const t = bookingLabels[locale],
    admin = page.admin;
  const [rows, setRows] = useState<Booking[]>();
  const [blocks, setBlocks] = useState<Blocks>();
  const [tab, setTab] = useState<Tab>('active');
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const reload = useCallback(async () => {
    if (tab === 'blocks' && admin) setBlocks(await api<Blocks>('admin/bookings/blocks'));
    else setRows(await api<Booking[]>(admin ? 'admin/bookings' : 'bookings'));
  }, [admin, tab]);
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
    if (!rows || tab !== 'active' || busy) return;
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
    } catch (e) {
      setError(saved ? t.savedRefresh : message(e, locale));
      if (e instanceof ApiError && e.status === 409) await reload().catch(() => {});
    } finally {
      setBusy(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    return saved;
  };
  const selected = tab === 'history' ? closed : live;
  const visible = rows?.filter((row) => matchesTab(row, tab) && (!filter || row.status === filter));
  const tabs: Tab[] = admin ? ['active', 'cancellations', 'history', 'blocks'] : ['active', 'history'];
  return (
    <main className="planning bookings">
      <a className="plan-back" href={'/' + locale + (page.packageId ? '/bookings' : '')}>
        ← {page.packageId ? t.mine : t.home}
      </a>
      <div className="booking-line booking-heading">
        <h1>{page.packageId ? t.request : admin ? t.queue : t.mine}</h1>
        {!admin && !page.packageId && (
          <a className="booking-button" href={'/' + locale + '/catalog?view=packages'}>
            {t.browse} →
          </a>
        )}
      </div>
      {page.packageId ? (
        <RequestForm packageId={page.packageId} locale={locale} />
      ) : (
        <>
          <p className="meta">
            {tab === 'cancellations' ? t.reviewCancellation : admin ? t.review : t.pay}{' '}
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
                    setTab(key);
                    setFilter('');
                  }}
                >
                  {t[key]}{' '}
                  {key !== 'blocks' && rows && (
                    <span>{numberLabel(rows.filter((row) => matchesTab(row, key)).length, locale)}</span>
                  )}
                </button>
              ))}
            </div>
            <div className="booking-line">
              {tab !== 'blocks' && tab !== 'cancellations' && (
                <select aria-label={t.all} value={filter} onChange={(e) => setFilter(e.target.value)}>
                  <option value="">{t.all}</option>
                  {selected.map((status) => (
                    <option key={status} value={status}>
                      {t[status]}
                    </option>
                  ))}
                </select>
              )}
              <button className="plain" disabled={busy} onClick={refresh}>
                ↻ {t.refresh}
              </button>
            </div>
          </div>
          {notice && (
            <p role="status" className="booking-notice">
              {notice}
            </p>
          )}
          {error && (
            <p role="alert" className="booking-notice">
              {error}
            </p>
          )}
          {busy && <p role="status">{copy[locale].loading}</p>}
          {tab === 'blocks' ? (
            blocks && <BlockEditor {...{ blocks, locale, busy, submit }} />
          ) : !rows?.length && rows && !admin ? (
            <section className="sheet booking-empty">
              <span className="rings" aria-hidden />
              <h2>{t.emptyTitle}</h2>
              <p>{t.emptyBody}</p>
            </section>
          ) : visible?.length === 0 ? (
            <p>{t.empty}</p>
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
