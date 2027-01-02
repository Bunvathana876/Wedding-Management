'use client';
import { Check, Flower2, MapPin } from 'lucide-react';
import { SaveDate } from '../ui/save-date';
import { useEffect, useRef, useState } from 'react';
import { api, ApiError, dateLabel, dayCount, localDay, type Locale } from '../planning/model';
import { labels } from '../planning/labels';
import { EntryPass } from './entry-pass';
import { Cover, type Design, type ProgramItem } from './design';
import { interval, stamp } from '../booking/model';
import { copy } from '../copy';
import { coordination } from './labels';

type Response = 'ATTENDING' | 'DECLINED';
type Invite = {
  guest: string;
  design: Design;
  program: ProgramItem[];
  partnerOne: string | null;
  partnerTwo: string | null;
  weddingDate: string | null;
  location: string | null;
  expiresAt: string;
  response: Response | null;
};
export function Invitation({ locale }: { locale: Locale }) {
  const [today, setToday] = useState(() => localDay(new Date().toISOString()));
  useEffect(() => {
    const timer = setInterval(() => setToday(localDay(new Date().toISOString())), 60000);
    return () => clearInterval(timer);
  }, []);
  const t = coordination[locale],
    other = locale === 'en' ? 'km' : 'en';
  const [data, setData] = useState<Invite>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<'closed' | 'failed' | 'arrived'>();
  const [saved, setSaved] = useState(false);
  const [fragment, setFragment] = useState('');
  const version = useRef(0);
  async function load(response?: Response) {
    const sequence = ++version.current;
    const token = window.location.hash.slice(1);
    setFragment(/^[0-9a-f]{64}$/.test(token) ? '#' + token : '');
    if (!response) setData(undefined);
    setBusy(true);
    setSaved(false);
    setError(undefined);
    try {
      if (!/^[0-9a-f]{64}$/.test(token)) throw new ApiError(404, '');
      const next = await api<Invite>(
        response ? 'rsvp/respond' : 'rsvp/preview',
        'POST',
        response ? { token, response } : { token },
      );
      if (sequence !== version.current) return;
      setData(next);
      setSaved(!!response);
    } catch (e) {
      if (sequence !== version.current) return;
      if (e instanceof ApiError && e.message === 'ALREADY_HERE') {
        setError('arrived');
        return;
      }
      setData(undefined);
      setError(e instanceof ApiError && e.status === 404 ? 'closed' : 'failed');
    } finally {
      if (sequence === version.current) setBusy(false);
    }
  }
  useEffect(() => {
    const refresh = () => void load();
    refresh();
    window.addEventListener('hashchange', refresh);
    return () => {
      version.current++;
      window.removeEventListener('hashchange', refresh);
    };
  }, []);
  useEffect(() => {
    if (!data || busy) return;
    // Let the server decide expiry even when the client clock is wrong.
    const delay = Date.parse(data.expiresAt) - Date.now();
    const timer = delay > 0 && delay < 2147483000 ? setTimeout(() => void load(), delay + 500) : undefined;
    const revisit = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener('visibilitychange', revisit);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', revisit);
    };
  }, [data, busy]);
  const names = data && [data.partnerOne, data.partnerTwo].filter(Boolean).join(' & ');
  return (
    <main className="rsvp-page">
      <div className={'rsvp-paper ' + (data?.design.theme ?? '')}>
        <a className="switch-language" href={'/' + other + '/rsvp' + fragment} lang={other}>
          {other === 'km' ? 'ខ្មែរ' : 'English'}
        </a>
        {data && <Cover design={data.design} />}
        {data ? (
          <>
            <span className="small-label">{t.guestTitle}</span>
            <h1>{names || copy[locale].brand}</h1>
            {data.weddingDate && (
              <div className="rsvp-date">{dateLabel(data.weddingDate, locale, 'full')}
                <br />{dayCount(data.weddingDate, today, locale)}
              </div>
            )}
            <div className="rsvp-rule" aria-hidden>
              <Flower2 size={24} />
            </div>
            <h2>
              {t.dear} {data.guest}
            </h2>
            <p>{data.design[locale] || t.invited}</p>
            <fieldset disabled={busy}>
              <legend>{t.question}</legend>
              <div className="rsvp-options">
                {(['ATTENDING', 'DECLINED'] as const).map((key) => (
                  <button
                    key={key}
                    aria-pressed={data.response === key}
                    disabled={data.response === key}
                    onClick={() => void load(key)}
                  >
                    {data.response === key && <Check size={17} />} {key === 'ATTENDING' ? t.yes : t.no}
                  </button>
                ))}
              </div>
            </fieldset>
            {data.response && (
              <p role="status" className="rsvp-reply">
                {saved ? t.thanks + ' ' : ''}
                {t.reply} · {t[data.response]}
              </p>
            )}
            {error === 'arrived' && <p role="alert">{locale === 'en' ? 'Already checked in. Contact your host.' : 'បានមកដល់រួចហើយ។ សូមទាក់ទងម្ចាស់កម្មវិធី។'}</p>}
            {data.response === 'ATTENDING' && !busy && (
              <EntryPass key={fragment} token={fragment.slice(1)} locale={locale} />
            )}
            {data.program.length > 0 && (
              <section className="invitation-program">
                <h2>{locale === 'en' ? 'Wedding program' : 'កម្មវិធីមង្គលការ'}</h2>
                {data.program.map((event, i) => (
                  <p key={i}>
                    <strong>{event.name}</strong><br />
                    {interval(event.starts_at, event.ends_at, locale)}
                    {event.location && <><br />{event.location}</>}
                  </p>
                ))}
              </section>
            )}
            {data.location && (
              <p>
                <MapPin size={16} /> <span style={{ userSelect: 'all' }}>{data.location}</span><br />
                <a href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(data.location)}
                  target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
                  {locale === 'en' ? 'Directions' : 'មើលផ្លូវ'}
                </a>
              </p>
            )}
            {data.weddingDate && data.response !== 'DECLINED' && (
              <SaveDate
                locale={locale}
                date={data.weddingDate}
                title={names || t.guestTitle}
                location={data.location}
              />
            )}
            <p className="rsvp-deadline">
              {t.updateHint}
              <br />
              {t.deadline} · {stamp(data.expiresAt, locale)}
              <br />
              {labels[locale].timeZone}
            </p>
          </>
        ) : error === 'closed' ? (
          <>
            <h2 role="alert">{t.unavailable}</h2>
            <p>{t.ask}</p>
          </>
        ) : error ? (
          <>
            <p role="alert">{copy[locale].failed}</p>
            <button onClick={() => load()}>{t.retry}</button>
          </>
        ) : (
          <p role="status">{copy[locale].loading}</p>
        )}
      </div>
    </main>
  );
}
