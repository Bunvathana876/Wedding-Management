import { WeddingNav } from '../planning/wedding-nav';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { api, ApiError, errorText, type Locale, type Status } from '../planning/model';
import { labels } from '../planning/labels';
import { coordination } from './labels';

export type Section = 'guests' | 'checklist';
export type Props = { id: string; locale: Locale };
export type ProjectView = {
  access?: 'OWNER' | 'VIEW' | 'EDIT';
  name: string;
  status: Status;
  revision: number;
};
export function updatedInbox() {
  window.dispatchEvent(new Event('wm-inbox'));
}
export function useSection<T extends ProjectView>({ id, locale }: Props, part: Section, paused: boolean) {
  const path = 'weddings/' + encodeURIComponent(id) + '/' + (part === 'guests' ? 'guests' : 'tasks');
  const t = coordination[locale];
  const [row, setRow] = useState<T>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [notice, setNotice] = useState('');
  const ready = !!row;
  useEffect(() => {
    if (paused || busy || stale) return;
    let active = true,
      loading = false;
    async function refresh() {
      if (loading || (ready && document.hidden)) return;
      loading = true;
      try {
        const data = await api<T>(path);
        if (active) {
          setRow(data);
          setError('');
        }
      } catch (e) {
        if (!active) return;
        if (e instanceof ApiError && [401, 403, 404].includes(e.status)) setRow(undefined);
        setError(errorText(e, locale));
      } finally {
        loading = false;
      }
    }
    if (!ready) void refresh();
    const timer = setInterval(refresh, 60000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [path, locale, ready, paused, busy, stale]);
  function clear() {
    setNotice('');
    setError('');
    setStale(false);
  }
  async function send(suffix: string, method: 'POST' | 'PATCH' | 'DELETE', data?: object) {
    if (!row || busy) return;
    setBusy(true);
    clear();
    try {
      const result =
        method === 'DELETE'
          ? await api<T>(path + suffix, 'DELETE', undefined, row.revision)
          : await api<T & { token?: string }>(path + suffix, method, data, suffix === '/arrivals' ? undefined : row.revision);
      const { token, ...next } = result as T & { token?: string };
      setRow(next as unknown as T);
      setNotice(t.updated);
      updatedInbox();
      return { token };
    } catch (e) {
      if (e instanceof ApiError && ['STALE_PROJECT', 'READ_ONLY'].includes(e.message)) {
        setStale(true);
        setError(t.stale);
      } else if (e instanceof ApiError && Object.hasOwn(t, e.message))
        setError(t[e.message as keyof typeof t]);
      else if (e instanceof ApiError && e.status === 400) setError(t.invalid);
      else setError(errorText(e, locale));
    } finally {
      setBusy(false);
    }
  }
  const feedback = (
    <>
      {error && <p role="alert">{error}</p>}
      {stale && (
        <button type="button" onClick={() => window.location.reload()}>
          {t.refresh}
        </button>
      )}
    </>
  );
  return {
    row,
    busy,
    feedback,
    error,
    editable: row?.status === 'PLANNING' && row.access !== 'VIEW',
    send,
    notice,
    clear,
    stale,
  };
}
export function ProjectHead({
  locale,
  id,
  part,
  row,
  children,
}: { part: Section; row?: ProjectView; children?: ReactNode } & Props) {
  const t = coordination[locale],
    p = labels[locale];
  return (
    <>
      {part === 'checklist' && row?.access !== 'OWNER' ? (
        <a className="plan-back" href={'/' + locale}>
          ← {t.sharedWithMe}
        </a>
      ) : (
        <WeddingNav id={id} locale={locale} current={part} />
      )}
      <div className="coord-line coord-title">
        <div>
          <span className="small-label">{row?.name}</span>
          <h1>{t[part]}</h1>
        </div>
        <div className="coord-actions">{children}</div>
      </div>
      {row && row.status !== 'PLANNING' && <p>{row.status === 'ARCHIVED' ? p.archived : p.readOnly}</p>}
    </>
  );
}
export function Modal({
  title,
  close,
  busy,
  children,
}: {
  title: string;
  close: () => void;
  busy: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="planner-dialog coord-dialog"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <h2>{title}</h2>
      {children}
    </dialog>
  );
}
