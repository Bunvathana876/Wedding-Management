import { PrintReport } from '../ui/print-report';
import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError, dateLabel, errorText, localDay, numberLabel, type Locale } from '../planning/model';
import { office, actions } from './labels';
import { stamp } from '../booking/model';
import { copy } from '../copy';
import {
  ArrowUpRight,
  CalendarCheck,
  ClipboardCheck,
  ClipboardList,
  CircleDollarSign,
  CircleX,
  Download,
  ListFilter,
  UserRound,
} from 'lucide-react';
import { Meter, Notice } from '../ui/primitives';
import { Modal } from '../coordination/common';

type Rank = { en: string; km: string; requests: number };
type Report = {
  from: string;
  to: string;
  totals: {
    requests: number;
    converted: number;
    cancelled: number;
    completed: number;
    conversionRate: number;
    cancellationRate: number;
    agreedUsd: string;
  };
  trend: { date: string; requests: number; converted: number; cancelled: number }[];
  shops: Rank[];
  services: Rank[];
  categories: Rank[];
  workload?: { pendingBookings: number; pendingCancellations: number };
};
type Customer = { id: string; email: string; displayName: string | null; active: boolean };
type Entry = {
  id: string;
  action: string;
  actorId: string | null;
  entityId: string | null;
  occurredAt: string;
};
type Page = { items: (Customer | Entry)[]; total: number; page: number; from?: string; to?: string };
function useData<T>(path: string, locale: Locale) {
  const [data, setData] = useState<T>(),
    [query, setQuery] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(true),
    [version, setVersion] = useState(0);
  useEffect(() => {
    let current = true;
    setBusy(true);
    setError('');
    api<T>(path + '?' + query)
      .then((row) => {
        if (current) setData(row);
      })
      .catch((e) => {
        if (current) {
          setData(undefined);
          setError(
            e instanceof ApiError && e.status === 400
              ? path.startsWith('reports')
                ? office[locale].range
                : office[locale].bad
              : errorText(e, locale),
          );
        }
      })
      .finally(() => {
        if (current) setBusy(false);
      });
    return () => {
      current = false;
    };
  }, [path, locale, query, version]);
  function reload(params = new URLSearchParams(query)) {
    setQuery(params.toString());
    setVersion((v) => v + 1);
  }
  function apply(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const p = new URLSearchParams();
    for (const [key, value] of new FormData(e.currentTarget))
      if (String(value).trim()) p.set(key, String(value).trim());
    reload(p);
  }
  const status = error ? (
    <p role="alert">{error}</p>
  ) : busy ? (
    <p role="status">{copy[locale].loading}</p>
  ) : null;
  return { data, apply, busy, reload, query, status };
}
function Dates({ locale, data }: { locale: Locale; data?: { from?: string; to?: string } }) {
  const t = office[locale];
  return (
    <>
      {(['from', 'to'] as const).map((k) => (
        <label key={k}>
          {t[k]}
          <input type="date" name={k} defaultValue={data?.[k]} min="1000-01-01" max="9999-12-31" required />
        </label>
      ))}
    </>
  );
}
function Ranking({ locale, rows, title }: { locale: Locale; rows: Rank[]; title: string }) {
  return (
    <section className="sheet">
      <h2>{title}</h2>
      {!rows.length && <p>{office[locale].empty}</p>}
      <ol className="gov-ranks">
        {rows.map((r, i) => (
          <li key={i}>
            <div>
              <span>{r[locale]}</span>
              <strong>{numberLabel(r.requests, locale)}</strong>
            </div>
            <div aria-hidden className="gov-strip">
              <i style={{ width: (100 * r.requests) / rows[0].requests + '%' }} />
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
function byMonth(days: Report['trend']) {
  const months: Report['trend'] = [];
  for (const day of days) {
    const date = day.date.slice(0, 7);
    const last = months[months.length - 1];
    if (last?.date === date) {
      last.requests += day.requests;
      last.converted += day.converted;
      last.cancelled += day.cancelled;
    } else months.push({ ...day, date });
  }
  return months;
}

export function Reports({ locale }: { locale: Locale }) {
  const { data, apply, busy, status, reload } = useData<Report>('reports/overview', locale),
    t = office[locale],
    n = (v: number) => numberLabel(v, locale);
  const [all, setAll] = useState(false);
  const icons = [ClipboardList, CalendarCheck, CircleX, CircleDollarSign];
  const a = data?.totals,
    w = data?.workload;
  const [monthly, setMonthly] = useState(false);
  const days = data?.trend ?? [];
  const series = monthly ? byMonth(days) : days;
  const peak = Math.max(1, ...series.map((d) => d.requests));
  const en = locale === 'en';
  const now = Date.now();
  const today = localDay(new Date(now).toISOString());
  const csv =
    data &&
    [
      [t.date, t.requested, t.accepted, t.cancelled],
      ...data.trend.map((day) => [day.date, day.requests, day.converted, day.cancelled]),
    ]
      .map((row) => row.join(','))
      .join('\r\n');
  return (
    <main className="planning gov">
      <div className="gov-head">
        <div>
          <h1>{t.insights}</h1>
          <p className="meta">{t.rangeHelp}</p>
        </div>
        {data && !busy && <PrintReport locale={locale} title={t.insights}
          summary={data.from + ' – ' + data.to + ' · ' + t.value + ' USD ' + data.totals.agreedUsd}
          headings={[t.date, t.requested, t.accepted, t.cancelled]}
          rows={series.map((d) => [d.date, n(d.requests), n(d.converted), n(d.cancelled)])} />}
        {data && !busy && data.trend.length > 0 && (
          <a
            className="report-export"
            download={`bookings-${data.from}-${data.to}.csv`}
            href={'data:text/csv;charset=utf-8,' + encodeURIComponent('\uFEFF' + csv)}
          >
            <Download size={18} /> {en ? 'Export daily CSV' : 'ទាញយកទិន្នន័យប្រចាំថ្ងៃ CSV'}
          </a>
        )}
      </div>
      <form className="gov-filter report-period" onSubmit={apply}>
        <div className="project-filters">
          {[1, 7, 30].map((days) => {
            const from = localDay(new Date(now - (days - 1) * 86400000).toISOString());
            return (
              <button
                key={days}
                type="button"
                disabled={busy}
                aria-pressed={data?.from === from && data.to === today}
                onClick={(event) => {
                  event.currentTarget.form?.reset();
                  setAll(false);
                  reload(new URLSearchParams({ from, to: today }));
                }}
              >
                {days === 1 ? (en ? 'Today' : 'ថ្ងៃនេះ') : en ? `Last ${days} days` : `${n(days)} ថ្ងៃចុងក្រោយ`}
              </button>
            );
          })}
        </div>
        <Dates key={data?.from + '/' + data?.to} data={data} locale={locale} />
        <button disabled={busy}>
          <ListFilter size={16} /> {t.apply}
        </button>
      </form>
      {status}
      {data && a && (
        <>
          {w && (
            <a className="gov-work" href={'/' + locale + '/admin/bookings'}>
              <strong>
                <ClipboardCheck size={20} /> {t.today}
              </strong>
              <span>
                {t.review} · {n(w.pendingBookings)}
              </span>
              <span>
                {t.pending} · {n(w.pendingCancellations)}
              </span>
              <small>
                {t.allTime} <ArrowUpRight size={17} />
              </small>
            </a>
          )}
          <div className="gov-totals">
            {[
              [t.requested, n(a.requests)],
              [t.conversion, n(a.conversionRate) + '%'],
              [t.cancellation, n(a.cancellationRate) + '%'],
              [
                t.value,
                '$' +
                  BigInt(a.agreedUsd.split('.')[0]).toLocaleString('en-US') +
                  '.' +
                  a.agreedUsd.split('.')[1],
              ],
            ].map(([k, v], i) => {
              const Icon = icons[i];
              return (
                <div key={k}>
                  <span>
                    <Icon size={18} /> {k}
                  </span>
                  <strong>{v}</strong>
                  {i === 1 && <Meter value={a.conversionRate} total={100} />}
                  {i === 2 && <Meter value={a.cancellationRate} total={100} />}
                </div>
              );
            })}
          </div>
          <div className="gov-caption">
            <span>
              {t.accepted} {n(a.converted)} · {t.cancelled} {n(a.cancelled)} · {t.completed} {n(a.completed)}
            </span>
            <span>{t.money}</span>
          </div>
          <section className="sheet gov-trend">
            <h2>{monthly ? (en ? 'Monthly requests' : 'សំណើកក់ប្រចាំខែ') : t.trend}</h2>
            <button className="plain" aria-pressed={monthly} onClick={() => { setMonthly(!monthly); setAll(false); }}>
              {en ? 'Group by month' : 'ដាក់ជាក្រុមតាមខែ'}
            </button>
            <p className="meta">
              {dateLabel(data.from, locale)} – {dateLabel(data.to, locale)} · {t.dates}
            </p>
            {!series.length ? (
              <p>{t.empty}</p>
            ) : (
              <>
                <div className="trend-chart" aria-hidden="true">
                  {series.slice(all ? 0 : -10).map((day) => (
                    <div key={day.date}>
                      <div className="trend-bars">
                        {(['requests', 'converted', 'cancelled'] as const).map((key) => (
                          <i key={key} style={{ height: (100 * day[key]) / peak + '%' }} />
                        ))}
                      </div>
                      {monthly ? day.date : day.date.slice(5)}
                    </div>
                  ))}
                </div>
                <div className="trend-key" aria-hidden="true">
                  <span>{t.requested}</span><span>{t.accepted}</span><span>{t.cancelled}</span>
                </div>
                <table aria-label={monthly ? (en ? "Monthly requests" : "សំណើកក់ប្រចាំខែ") : t.trend}>
                  <thead>
                    <tr>
                      <th>{t.date}</th>
                      <th>{t.requested}</th>
                      <th>{t.accepted}</th>
                      <th>{t.cancelled}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {series
                      .slice(all ? 0 : -10)
                      .reverse()
                      .map((day) => (
                        <tr key={day.date}>
                          <th scope="row">{monthly ? day.date : dateLabel(day.date, locale)}</th>
                          <td>
                            {n(day.requests)}
                            <Meter value={day.requests} total={peak} />
                          </td>
                          <td>
                            {n(day.converted)}
                            <Meter value={day.converted} total={peak} />
                          </td>
                          <td>
                            {n(day.cancelled)}
                            <Meter value={day.cancelled} total={peak} />
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
                {series.length > 10 && (
                  <button className="plain" onClick={() => setAll(!all)}>
                    {all ? t.less : t.more}
                  </button>
                )}
              </>
            )}
            <p className="meta">{t.metric}</p>
          </section>
          <div className="gov-split">
            <Ranking title={en ? 'Services by confirmations' : 'សេវាតាមចំនួនកក់បានបញ្ជាក់'} rows={data.services} locale={locale} />
            <Ranking title={t.topShops} rows={data.shops} locale={locale} />
            <Ranking title={t.topCategories} rows={data.categories} locale={locale} />
          </div>
          <p className="meta">{t.categories}</p>
        </>
      )}
    </main>
  );
}
export function Directory({ locale, audit }: { locale: Locale; audit: boolean }) {
  const { data, apply, busy, status, reload, query } = useData<Page>(
      audit ? 'admin/audit' : 'admin/customers',
      locale,
    ),
    t = office[locale],
    n = (v: number) => numberLabel(v, locale);
  const [target, setTarget] = useState<Customer>(),
    [saving, setSaving] = useState(false),
    [failure, setFailure] = useState(''),
    [saved, setSaved] = useState('');
  const lang = locale === 'en' ? 0 : 1;
  async function change() {
    if (!target || saving) return;
    setSaving(true);
    setFailure('');
    try {
      await api('admin/customers/' + target.id, 'PATCH', { active: !target.active });
      setTarget(undefined);
      setSaved(t.changed);
      reload();
    } catch (e) {
      setFailure(errorText(e, locale));
    } finally {
      setSaving(false);
    }
  }
  function go(page: number) {
    const p = new URLSearchParams(query);
    p.set('page', String(page));
    reload(p);
  }
  return (
    <main className="planning gov">
      <a href={'/' + locale + '/reports'}>← {t.reports}</a>
      <h1>{audit ? t.audit : t.customers}</h1>
      {audit && <p className="meta">{t.auditHelp}</p>}
      <form
        className="gov-filter gov-find"
        onSubmit={(e) => {
          setSaved('');
          apply(e);
        }}
      >
        {audit ? (
          <>
            <Dates data={data} locale={locale} />
            <label>
              {t.action}
              <select name="action">
                <option value="">{t.all}</option>
                {Object.entries(actions).map(([code, a]) => (
                  <option key={code} value={code}>
                    {a[lang]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t.id}
              <input name="id" maxLength={36} placeholder="UUID" />
            </label>
          </>
        ) : (
          <>
            <label>
              {t.search}
              <input name="q" type="search" maxLength={254} />
            </label>
            <label>
              {t.status}
              <select name="status">
                <option value="">{t.all}</option>
                <option value="active">{t.active}</option>
                <option value="suspended">{t.suspended}</option>
              </select>
            </label>
          </>
        )}
        <button disabled={busy}>
          <ListFilter size={16} /> {t.apply}
        </button>
      </form>
      {status}
      {saved && <Notice>{saved}</Notice>}
      {data && (
        <>
          <div className="gov-list sheet">
            {!data.items.length && <p>{t.empty}</p>}
            {data.items.map((row) =>
              'email' in row ? (
                <article key={row.id} className="gov-person">
                  <div>
                    <UserRound aria-hidden />
                    <h3 data-private={!row.displayName}>{row.displayName || row.email}</h3>
                    {row.displayName && <div data-private>{row.email}</div>}
                    <div className="meta">{row.id}</div>
                  </div>
                  <span className={row.active ? 'gov-on' : 'gov-off'}>
                    {row.active ? t.active : t.suspended}
                  </span>
                  <button
                    className="plain"
                    disabled={busy}
                    onClick={() => {
                      setFailure('');
                      setSaved('');
                      setTarget(row);
                    }}
                  >
                    {row.active ? t.suspend : t.activate}
                  </button>
                </article>
              ) : (
                <article key={row.id} className="gov-entry">
                  <div>
                    <h3>{actions[row.action]?.[lang] ?? row.action}</h3>
                    <time className="meta">{stamp(row.occurredAt, locale)}</time>
                  </div>
                  <div>
                    <span>{t.actor}</span>
                    <div className="meta">{row.actorId ?? t.system}</div>
                  </div>
                  <div>
                    <span>{t.record}</span>
                    <div className="meta">{row.entityId ?? '—'}</div>
                  </div>
                </article>
              ),
            )}
          </div>
          <div className="gov-pages">
            <span>
              {t.total} {n(data.total)} · {t.page} {n(data.page)}
            </span>
            <button className="plain" disabled={busy || data.page <= 1} onClick={() => go(data.page - 1)}>
              ← {t.previous}
            </button>
            <button
              className="plain"
              disabled={busy || data.page * 20 >= data.total}
              onClick={() => go(data.page + 1)}
            >
              {t.next} →
            </button>
          </div>
        </>
      )}
      {target && (
        <Modal
          title={target.active ? t.suspend : t.activate}
          close={() => setTarget(undefined)}
          busy={saving}
        >
          <strong data-private>{target.email}</strong>
          <p>{target.active ? t.warning : t.resume}</p>
          {failure && <p role="alert">{failure}</p>}
          <div className="gov-pages">
            <button className="plain" disabled={saving} onClick={() => setTarget(undefined)}>
              {t.cancel}
            </button>
            <button disabled={saving} onClick={change}>
              {target.active ? t.suspend : t.activate}
            </button>
          </div>
        </Modal>
      )}
    </main>
  );
}
