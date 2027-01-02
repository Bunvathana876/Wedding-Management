import { Arrivals } from './arrivals';
import { DesignEditor, type Design, type ProgramItem } from './design';
import { UserRound, UserPlus, Search, RefreshCw, Printer, X } from 'lucide-react';
import { Seating } from './seating';
import { Notice } from '../ui/primitives';
import { useRef, useState } from 'react';
import { copy } from '../copy';
import { labels } from '../planning/labels';
import { dateLabel, localTime, numberLabel, type Locale } from '../planning/model';
import { stamp } from '../booking/model';
import { coordination } from './labels';
import { Modal, ProjectHead, useSection, type ProjectView, type Props } from './common';

const responses = ['PENDING', 'ATTENDING', 'DECLINED'] as const;
type Reply = (typeof responses)[number];
type Person = {
  id: string;
  name: string;
  email: string | null;
  tableId: string | null;
  arrivedAt: string | null;
  response: Reply;
  source: 'OWNER' | 'GUEST' | null;
  respondedAt: string | null;
  link: 'NONE' | 'REVOKED' | 'ACTIVE' | 'EXPIRED';
  expiresAt: string | null;
};
export type GuestList = ProjectView & {
  entry?: { guestId: string; duplicate: boolean };
  partnerOne: string | null;
  partnerTwo: string | null;
  invitationDesign: Design;
  events: (ProgramItem & { id: string; show_on_invitation: boolean })[];
  tables: { id: string; name: string; capacity: number; x_pct: number | null; y_pct: number | null }[];
  guests: Person[];
  counts: Record<Reply | 'total', number>;
  weddingDate: string | null;
};
type Action =
  | { type: 'addGuest' }
  | { type: 'editGuest' | 'removeGuest' | 'invite' | 'rotate' | 'revokeTitle' | 'record'; guest: Person };
function Share({ token, locale, close }: { token: string; locale: Locale; close: () => void }) {
  const t = coordination[locale],
    ref = useRef<HTMLInputElement>(null);
  const url = window.location.origin + '/' + locale + '/rsvp#' + token;
  const [feedback, setFeedback] = useState('');
  async function copyLink() {
    ref.current?.select();
    try {
      await navigator.clipboard.writeText(url);
      setFeedback(t.copied);
    } catch {
      setFeedback(t.copyHelp);
    }
  }
  return (
    <Modal title={t.link} close={close} busy={false}>
      <p>{t.onlyOnce}</p>
      <input aria-label={t.link} readOnly ref={ref} value={url} onFocus={(e) => e.target.select()} />
      <p role="status">{feedback}</p>
      <div className="plan-actions">
        <button className="plain" onClick={close}>
          {t.close}
        </button>
        <button onClick={copyLink}>{t.copy}</button>
      </div>
    </Modal>
  );
}
function Reminder({ name, locale }: { name: string; locale: Locale }) {
  const [copied, setCopied] = useState(false);
  const en = locale === 'en';
  const message = 'សួស្តី ' + name + ' សូមបញ្ជាក់វត្តមានតាមតំណអញ្ជើញដែលបានផ្ញើជូន។ អរគុណ!\n' +
    'Hello ' + name + ', please reply using your wedding invitation link. Thank you!';
  return (
    <details className="reminder">
      <summary>{en ? 'RSVP reminder' : 'រំលឹកការឆ្លើយតប'}</summary>
      <textarea readOnly value={message} aria-label={en ? 'Reminder' : 'សាររំលឹក'} onFocus={(e) => e.target.select()} />
      <button className="plain" onClick={async (e) => {
        const field = e.currentTarget.previousElementSibling as HTMLTextAreaElement;
        try { await navigator.clipboard.writeText(message); setCopied(true); }
        catch { field.select(); }
      }}>{copied ? coordination[locale].copied : en ? 'Copy reminder' : 'ចម្លងសារ'}</button>
    </details>
  );
}

function defaultDeadline(date: string | null) {
  const before = date ? Date.parse(date + 'T18:00:00+07:00') - 86400000 : 0;
  return localTime(new Date(before > Date.now() ? before : Date.now() + 30 * 86400000).toISOString());
}
export function Guests({ locale, id }: Props) {
  const t = coordination[locale];
  const [action, setAction] = useState<Action>();
  const [designing, setDesigning] = useState(false);
  const [token, setToken] = useState('');
  const { row, busy, feedback, error, send, editable, notice, clear, stale } = useSection<GuestList>(
    { locale, id },
    'guests',
    !!action || !!token || designing,
  );
  const [filter, setFilter] = useState<Reply | 'total'>(() => {
    if (typeof window === 'undefined') return 'total';
    const reply = new URLSearchParams(window.location.search).get('reply');
    return responses.find((key) => key === reply) ?? 'total';
  });
  const [query, setQuery] = useState('');
  const [linkFilter, setLinkFilter] = useState('');
  function resetFilters() {
    setQuery('');
    setFilter('total');
    setLinkFilter('');
  }
  const guest = action && 'guest' in action ? action.guest : undefined;
  function open(a?: Action) {
    clear();
    setAction(a);
  }
  async function save(data: FormData) {
    if (!action) return;
    const base = '/' + guest?.id;
    let result;
    switch (action.type) {
      case 'addGuest':
        result = await send('', 'POST', Object.fromEntries(data));
        break;
      case 'editGuest':
        result = await send(base, 'PATCH', Object.fromEntries(data));
        break;
      case 'record':
        result = await send(base + '/response', 'PATCH', {
          response: data.get('response') === 'PENDING' ? null : data.get('response'),
        });
        break;
      case 'removeGuest':
        result = await send(base, 'DELETE');
        break;
      case 'revokeTitle':
        result = await send(base + '/invitation', 'DELETE');
        break;
      default:
        result = await send(base + '/invitation', 'POST', { expiresAt: data.get('deadline') + '+07:00' });
    }
    if (result) {
      setAction(undefined);
      setToken(result.token || '');
      if (action.type === 'addGuest' || action.type === 'editGuest' || action.type === 'record') {
        resetFilters();
      }
    }
  }
  const term = query.trim().toLowerCase();
  const visible = (row?.guests ?? []).filter(
    (g) =>
      (filter === 'total' || g.response === filter) &&
      (!linkFilter || (linkFilter === 'INACTIVE' ? g.link !== 'ACTIVE' : g.link === linkFilter)) &&
      [g.name, g.email].join(' ').toLowerCase().includes(term),
  );
  const tableNames = new Map(row?.tables.map((t) => [t.id, t.name]));
  const resultCount =
    row && [visible.length, row.guests.length].map((n) => numberLabel(n, locale)).join(' / ');
  return (
    <main className="planning coord">
      <ProjectHead {...{ locale, id, row }} part="guests">
        <button className="plain" onClick={() => window.location.reload()}>
          <RefreshCw size={16} /> {t.refresh}
        </button>
        {editable && (
          <button onClick={() => open({ type: 'addGuest' })}>
            <UserPlus size={18} /> {t.addGuest}
          </button>
        )}
      </ProjectHead>
      {!action && feedback}
      {notice && <Notice>{notice}</Notice>}
      {row ? (
        <>
          <div className="guest-counts">
            {(['total', ...responses] as const).map((key) => (
              <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
                <span>{t[key]}</span>
                <strong>{numberLabel(row.counts[key], locale)}</strong>
              </button>
            ))}
          </div>
          {editable && <Arrivals {...{ row, locale, busy, send, error }} canPrint={visible.length > 0} />}
          {editable && (designing ? (
            <DesignEditor {...{ row, locale, busy, send }} close={() => setDesigning(false)} />
          ) : (
            <button className="plain" onClick={() => setDesigning(true)}>
              {locale === 'en' ? 'Design invitation' : 'រចនាធៀបការ'}
            </button>
          ))}
          <Seating row={row} locale={locale} editable={editable} send={send} busy={busy} />
          <section className="sheet guest-list">
            <div className="guest-tools">
              <div className="guest-search">
                <Search size={18} />
                <input
                  type="search"
                  aria-label={t.search}
                  placeholder={t.search}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <select
                aria-label={t.linkStatus}
                value={linkFilter}
                onChange={(e) => setLinkFilter(e.target.value)}
              >
                <option value="">{t.allLinks}</option>
                {(['ACTIVE', 'INACTIVE', 'NONE', 'EXPIRED', 'REVOKED'] as const).map((key) => (
                  <option value={key} key={key}>
                    {t[key]}
                  </option>
                ))}
              </select>
              <button
                className="plain"
                disabled={!visible.length || busy || !!error}
                onClick={() => window.print()}
              >
                <Printer size={17} aria-hidden />
                {t.printList}
              </button>
            </div>
            <div className="coord-actions guest-results">
              <span role="status" className="meta">
                {t.showing} {resultCount}
              </span>
              {(query || linkFilter || filter !== 'total') && (
                <button className="plain" onClick={resetFilters}>
                  <X size={15} aria-hidden />
                  {t.clearFilters}
                </button>
              )}
            </div>
            {!visible.length && <p>{row.guests.length ? t.empty : t.emptyGuests}</p>}
            {visible.map((g) => (
              <article className="guest-row" key={g.id}>
                <div>
                  <h3>
                    <UserRound size={18} aria-hidden />
                    {g.name}
                  </h3>
                  {g.email && <div className="meta" data-private>{g.email}</div>}
                  {editable && (
                    <div className="coord-actions">
                      <button className="plain" onClick={() => open({ type: 'editGuest', guest: g })}>
                        {t.edit}
                      </button>
                      <button className="plain" onClick={() => open({ type: 'removeGuest', guest: g })}>
                        {t.remove}
                      </button>
                    </div>
                  )}
                </div>
                <div>
                  <span className={'coord-badge ' + g.response}>{t[g.response]}</span>
                  {g.tableId && (
                    <div className="meta">
                      {t.table} · {tableNames.get(g.tableId)}
                    </div>
                  )}
                  {g.respondedAt && (
                    <div className="meta">
                      {g.source && (g.source === 'OWNER' ? t.manual : t.byGuest) + ' · '}
                      {stamp(g.respondedAt, locale)}
                    </div>
                  )}
                  {editable && (
                    <button className="plain" onClick={() => open({ type: 'record', guest: g })}>
                      {t.record}
                    </button>
                  )}
                </div>
                <div>
                  <span className="meta">{t[g.link]}</span>
                  {editable && g.response === 'PENDING' && g.link === 'ACTIVE' && <Reminder name={g.name} locale={locale} />}
                  {g.expiresAt && g.link !== 'REVOKED' && (
                    <div className="meta">
                      {t.deadline} · {stamp(g.expiresAt, locale)}
                    </div>
                  )}
                  {editable && (
                    <div className="coord-actions">
                      <button
                        onClick={() => open({ type: g.link === 'ACTIVE' ? 'rotate' : 'invite', guest: g })}
                      >
                        {g.link === 'ACTIVE' ? t.rotate : t.invite}
                      </button>
                      {g.link === 'ACTIVE' && (
                        <button className="plain" onClick={() => open({ type: 'revokeTitle', guest: g })}>
                          {t.revoke}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            ))}
          </section>
          <section className="check-in">
            <h2>{t.checkIn}</h2>
            <p>
              {row.name}
              {row.weddingDate && ' · ' + dateLabel(row.weddingDate, locale)}
            </p>
            <table>
              <caption>
                {t.showing} {resultCount}
              </caption>
              <thead>
                <tr>
                  <th>{t.guest}</th>
                  <th>{t.status}</th>
                  {row.tables.length > 0 && <th>{t.table}</th>}
                  <th>{t.arrived}</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((g) => (
                  <tr key={g.id}>
                    <td>{g.name}</td>
                    <td>{t[g.response]}</td>
                    {row.tables.length > 0 && <td>{g.tableId ? tableNames.get(g.tableId) : '—'}</td>}
                    <td>
                      {g.arrivedAt ? stamp(g.arrivedAt, locale) : <span aria-hidden />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          {action && (
            <Modal title={t[action.type]} busy={busy} close={() => open()}>
              <form
                className="plan-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void save(new FormData(e.currentTarget));
                }}
              >
                {action.type === 'addGuest' || action.type === 'editGuest' ? (
                  <>
                    <label>
                      {t.name}
                      <input name="name" required maxLength={160} defaultValue={guest?.name} />
                    </label>
                    <label>
                      {t.email}
                      <input name="email" type="email" maxLength={254} defaultValue={guest?.email ?? ''} />
                    </label>
                  </>
                ) : (
                  <h3>{guest?.name}</h3>
                )}
                {action.type === 'record' && (
                  <label>
                    {t.status}
                    <select name="response" defaultValue={guest?.response}>
                      {responses.map((key) => (
                        <option key={key} value={key}>
                          {t[key]}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {action.type === 'removeGuest' && <p>{t.deleteHint}</p>}
                {action.type === 'revokeTitle' && <p>{t.revokeHint}</p>}
                {(action.type === 'invite' || action.type === 'rotate') && (
                  <>
                    <label>
                      {t.deadline}
                      <input
                        name="deadline"
                        type="datetime-local"
                        required
                        defaultValue={defaultDeadline(row.weddingDate)}
                      />
                    </label>
                    <p className="hint">{labels[locale].timeZone}</p>
                    <p>{t.exposure}</p>
                    {action.type === 'rotate' && <p>{t.rotateHint}</p>}
                  </>
                )}
                {feedback}
                <div className="plan-actions">
                  <button className="plain" disabled={busy} type="button" onClick={() => open()}>
                    {t.cancel}
                  </button>
                  <button
                    disabled={busy || stale}
                    className={['removeGuest', 'revokeTitle'].includes(action.type) ? 'danger' : ''}
                  >
                    {action.type === 'removeGuest'
                      ? t.remove
                      : action.type === 'revokeTitle'
                        ? t.revoke
                        : action.type === 'invite' || action.type === 'rotate'
                          ? t[action.type]
                          : t.save}
                  </button>
                </div>
              </form>
            </Modal>
          )}
          {token && <Share {...{ token, locale }} close={() => setToken('')} />}
        </>
      ) : (
        !error && <p>{copy[locale].loading}</p>
      )}
    </main>
  );
}
