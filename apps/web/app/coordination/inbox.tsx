import { createContext, useContext, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError, dateLabel, numberLabel, type Locale } from '../planning/model';
import { nameOf, stamp, type Status } from '../booking/model';
import { bookingLabels } from '../booking/labels';
import { Bell } from 'lucide-react';
import { copy } from '../copy';
import { coordination } from './labels';
import { Modal } from './common';

type Notice = {
  id: string;
  key: string;
  label: string;
  weddingId?: string;
  dueOn?: string;
  service?: { locale: string; name: string }[];
  createdAt: string;
  readAt: string | null;
};
type InboxData = { rows: Notice[]; error: string; refresh: () => Promise<void> };
const InboxContext = createContext<InboxData | null>(null);
export function InboxProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  const [rows, setRows] = useState<Notice[]>([]);
  const [error, setError] = useState('');
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    const ticket = ++sequence.current;
    try {
      const data = await api<Notice[]>('notifications');
      if (ticket !== sequence.current) return;
      setRows(data);
      setError('');
    } catch (e) {
      if (ticket !== sequence.current) return;
      if (e instanceof ApiError && [401, 403].includes(e.status)) setRows([]);
      setError(copy[locale].failed);
    }
  }, [locale]);
  useEffect(() => {
    const update = () => {
      if (!document.hidden) void refresh();
    };
    update();
    const timer = setInterval(update, 60000);
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    window.addEventListener('wm-inbox', update);
    return () => {
      sequence.current++;
      clearInterval(timer);
      window.removeEventListener('focus', update);
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('wm-inbox', update);
    };
  }, [refresh]);
  return <InboxContext.Provider value={{ rows, error, refresh }}>{children}</InboxContext.Provider>;
}
function describe(n: Notice, locale: Locale, admin: boolean) {
  const t = coordination[locale];
  const names: Record<string, string> = {
    TASK_UPCOMING: t.taskUpcoming,
    TASK_TODAY: t.taskToday,
    TASK_OVERDUE: t.taskOverdue,
    RSVP_ATTENDING: t.accepted,
    RSVP_DECLINED: t.declined,
    ADMIN_REQUEST: t.newBooking,
    ADMIN_CANCELLATION: t.newCancellation,
    CANCELLATION_REJECTED: t.rejected,
  };
  const title = names[n.key] ?? t.booking + ' · ' + bookingLabels[locale][n.key.slice(8) as Status];
  const link =
    '/' +
    locale +
    '/' +
    (n.weddingId
      ? 'weddings/' + n.weddingId + (n.key.startsWith('TASK_') ? '/checklist' : '/guests')
      : admin
        ? 'admin/bookings'
        : 'bookings');
  return { title, link };
}

export function RecentNotices({ locale, weddingId }: { locale: Locale; weddingId: string }) {
  const { rows: notices, error, refresh } = useContext(InboxContext)!;
  const rows = notices.filter((notice) => notice.weddingId === weddingId);
  const t = coordination[locale];
  return (
    <section>
      <h3>
        <Bell size={18} /> {t.inbox}
      </h3>
      {error ? <p role="alert">{error} <button onClick={refresh}>{locale === 'en' ? 'Retry' : 'ព្យាយាមម្ដងទៀត'}</button></p> : !rows.length && <p>{t.emptyInbox}</p>}
      {rows.slice(0, 3).map((n) => {
        const { title, link } = describe(n, locale, false);
        return (
          <a className="next-item" href={link} key={n.id}>
            <strong>{title}</strong>
            <span>
              {n.service ? nameOf(n.service, locale) : n.label} · {stamp(n.createdAt, locale)}
            </span>
          </a>
        );
      })}
    </section>
  );
}

export function Inbox({ locale, admin }: { locale: Locale; admin: boolean }) {
  const t = coordination[locale];
  const { rows, refresh, error: loadError } = useContext(InboxContext)!;
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState(false);
  const [saveError, setError] = useState('');
  const error = loadError || saveError;
  async function read(id?: string) {
    setError('');
    setBusy(true);
    try {
      await api('notifications/' + (id ? id + '/' : '') + 'read', 'POST', {});
      await refresh();
    } catch {
      setError(copy[locale].failed);
    } finally {
      setBusy(false);
    }
  }
  const count = rows.filter((n) => !n.readAt).length;
  return (
    <>
      <button
        className="inbox-link"
        title={t.inbox}
        onClick={() => {
          setOpened(true);
          setError('');
          void refresh();
        }}
      >
        <Bell size={19} aria-hidden /> {t.inbox}
        {count > 0 && <span>{numberLabel(count, locale)}</span>}
      </button>
      {opened && (
        <Modal title={t.inbox} busy={busy} close={() => setOpened(false)}>
          <div className="coord-line">
            <button className="plain" disabled={busy} onClick={() => setOpened(false)}>
              {t.close}
            </button>
            {count > 0 && (
              <button disabled={busy} onClick={() => read()}>
                {t.readAll}
              </button>
            )}
          </div>
          {error ? <p role="alert">{error}</p> : !rows.length && <p>{t.emptyInbox}</p>}
          {rows.map((n) => {
            const { title, link } = describe(n, locale, admin);
            return (
              <article key={n.id} className={'inbox-item' + (n.readAt ? '' : ' unread')}>
                <a href={link}>{title} ↗</a>
                <p>
                  {n.service && nameOf(n.service, locale) + ' · '}
                  {n.label}
                  {n.dueOn && ' · ' + dateLabel(n.dueOn, locale)}
                </p>
                <div className="coord-line">
                  <time>{stamp(n.createdAt, locale)}</time>
                  {!n.readAt && (
                    <button disabled={busy} className="plain" onClick={() => read(n.id)}>
                      {t.read}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </Modal>
      )}
    </>
  );
}
