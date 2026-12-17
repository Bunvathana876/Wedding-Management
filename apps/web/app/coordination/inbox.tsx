import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError, dateLabel, numberLabel, type Locale } from '../planning/model';
import { nameOf, stamp, type Status } from '../booking/model';
import { bookingLabels } from '../booking/labels';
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
export function Inbox({ locale, admin }: { locale: Locale; admin: boolean }) {
  const t = coordination[locale];
  const [rows, setRows] = useState<Notice[]>([]);
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState(false);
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
  async function read(id?: string) {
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
  return (
    <>
      <button
        className="inbox-link"
        onClick={() => {
          setOpened(true);
          void refresh();
        }}
      >
        {t.inbox}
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
