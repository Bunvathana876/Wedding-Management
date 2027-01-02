import { interval } from '../booking/model';
import { PrintReport } from '../ui/print-report';
import { BackLink } from '../ui/primitives';
import { useEffect, useState } from 'react';
import { downloadCalendar } from '../ui/save-date';
import { CalendarArrowDown, Plus, MapPin, Pencil } from 'lucide-react';
import { WeddingNav } from './wedding-nav';
import { copy } from '../copy';
import { labels } from './labels';
import {
  api,
  couple,
  dateLabel,
  dayCount,
  errorText,
  localDay,
  localTime,
  type Ceremony,
  type Locale,
  type Plan,
} from './model';
import { Calendar, Essentials, takesPlaceOn } from './calendar';
import { Editor, type Action } from './editor';

// Events are sorted by start. The furthest open interval catches nested overlaps too.
function conflicting(events: Ceremony[]) {
  const result = new Set<string>();
  let latest: Ceremony | undefined;
  for (const item of events) {
    if (latest && latest.endsAt > item.startsAt) {
      result.add(item.id);
      result.add(latest.id);
    }
    if (!latest || item.endsAt > latest.endsAt) latest = item;
  }
  return result;
}
function timeRange(item: Ceremony, locale: Locale) {
  const start = localTime(item.startsAt),
    end = localTime(item.endsAt);
  const overnight = start.slice(0, 10) !== end.slice(0, 10);
  return (
    start.slice(11) + ' – ' + (overnight ? dateLabel(end.slice(0, 10), locale) + ' · ' : '') + end.slice(11)
  );
}

export function WeddingPlan({ id, locale }: { id: string; locale: Locale }) {
  const t = labels[locale];
  const [project, setProject] = useState<Plan>();
  const [action, setAction] = useState<Action>();
  const [selected, setSelected] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now);
  const today = localDay(new Date(now).toISOString());
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    let active = true;
    api<Plan>('weddings/' + encodeURIComponent(id))
      .then((row) => {
        if (active) setProject(row);
      })
      .catch((e) => {
        if (active) setError(errorText(e, locale));
      });
    return () => {
      active = false;
    };
  }, [id, locale, version]);
  function saved(note: string) {
    setAction(undefined);
    setProject(undefined);
    setSelected('');
    setMessage(note);
    setVersion((v) => v + 1);
  }
  function selectDay(day: string) {
    setSelected(day);
    if (window.matchMedia('(max-width:780px)').matches) {
      document.getElementById('agenda-title')?.focus();
    }
  }
  const back = <BackLink href={'/' + locale}>{t.back}</BackLink>;
  if (error)
    return (
      <main className="planning">
        {back}
        <p role="alert">{error}</p>
        <button onClick={() => window.location.reload()}>{t.reload}</button>
      </main>
    );
  if (!project)
    return (
      <main className="planning" role="status">
        {copy[locale].loading}
      </main>
    );
  const editable = project.status === 'PLANNING';
  const current = project.events.filter((e) => Date.parse(e.startsAt) <= now && Date.parse(e.endsAt) > now);
  const next = project.events.find((e) => Date.parse(e.startsAt) > now);
  const en = locale === 'en';
  const clashes = conflicting(project.events);
  const visible = selected ? project.events.filter((event) => takesPlaceOn(event, selected)) : project.events;
  const days = new Map<string, Ceremony[]>();
  for (const item of visible) {
    const day = localDay(item.startsAt);
    if (!days.has(day)) days.set(day, []);
    days.get(day)!.push(item);
  }
  return (
    <main className="planning">
      <div className="plan-top">
        {back}
        <div className="plan-actions">
          {editable && (
            <button className="plain" onClick={() => setAction({ type: 'complete' })}>
              {t.complete}
            </button>
          )}
          {project.status === 'COMPLETED' && (
            <button onClick={() => setAction({ type: 'reopen' })}>{t.reopen}</button>
          )}
          {project.status === 'ARCHIVED' ? (
            <button onClick={() => setAction({ type: 'restore' })}>{t.restore}</button>
          ) : (
            <button className="plain" onClick={() => setAction({ type: 'archive' })}>
              {t.archive}
            </button>
          )}
        </div>
      </div>
      <WeddingNav id={id} locale={locale} current="plan" />
      <section className="plan-banner">
        <div>
          <div className="small-label">{t[project.status]}</div>
          <h1>{project.name}</h1>
          {couple(project) && <p className="couple">{couple(project)}</p>}
          {project.location && (
            <p>
              <MapPin size={17} /> {project.location}
            </p>
          )}
          {editable && (
            <button className="light-button" onClick={() => setAction({ type: 'project' })}>
              <Pencil size={16} /> {t.editProject}
            </button>
          )}
        </div>
        <div className="big-date">
          <span className="rings" aria-hidden />
          <span>{t.date}</span>
          <strong>{project.weddingDate ? dateLabel(project.weddingDate, locale) : t.undated}</strong>
          {project.weddingDate && editable && <span>{dayCount(project.weddingDate, today, locale)}</span>}
        </div>
      </section>
      {project.notes && (
        <details className="project-notes">
          <summary>{t.notes}</summary>
          <p>{project.notes}</p>
        </details>
      )}
      {!editable && <p>{project.status === 'ARCHIVED' ? t.archived : t.readOnly}</p>}
      <div role="status" className="notice">
        {message}
      </div>
      {(current.length > 0 || next) && (
        <details className="sheet run-sheet">
          <summary>{en ? 'Ceremony run sheet' : 'លំដាប់ពិធី'}</summary>
          {current.map((e) => (
            <section key={e.id}>
              <h2>{en ? 'Now' : 'ឥឡូវនេះ'} · {e.name}</h2>
              {interval(e.startsAt, e.endsAt, locale)} · {e.location}
              {now - Date.parse(e.startsAt) >= 300000 && (
                <p className="warning">{en ? 'Scheduled start has passed. Check for delays.' : 'ហួសម៉ោងចាប់ផ្ដើម។ សូមពិនិត្យការយឺតយ៉ាវ។'}</p>
              )}
            </section>
          ))}
          {next && <section>
            <h2>{en ? 'Next' : 'បន្ទាប់'} · {next.name}</h2>
            {interval(next.startsAt, next.endsAt, locale)} · {next.location}
          </section>}
        </details>
      )}
      <div className="planner-layout">
        <section className="agenda">
          <div className="schedule-heading">
            <div>
              <h2 id="agenda-title" tabIndex={-1}>
                {t.schedule}
              </h2>
              <span className="meta">{t.timeZone}</span>
            </div>
            <div className="plan-actions">
              <PrintReport locale={locale} title={project.name}
                summary={[couple(project), project.location, selected ?? project.weddingDate, t.timeZone].filter(Boolean).join(' · ')}
                headings={[t.schedule, t.date, t.location]}
                rows={visible.map((e) => [e.name, interval(e.startsAt, e.endsAt, locale), e.location ?? '—'])} />
              {visible.length > 0 && (
                <button
                  className="plain"
                  onClick={() =>
                    downloadCalendar(selected ? 'schedule-' + selected : 'wedding-schedule', visible)
                  }
                >
                  <CalendarArrowDown size={18} aria-hidden />
                  {selected ? t.exportDay : t.exportSchedule}
                </button>
              )}
              {editable && (
                <button onClick={() => setAction({ type: 'event' })}>
                  <Plus size={18} /> {t.add}
                </button>
              )}
            </div>
          </div>
          {selected && (
            <div className="day-filter">
              <strong>{dateLabel(selected, locale)}</strong>
              <button className="plain" onClick={() => setSelected('')}>
                {t.showAll}
              </button>
            </div>
          )}
          {!visible.length && <p className="empty-plan">{selected ? t.emptyDay : t.empty}</p>}
          {Array.from(days, ([day, events]) => (
            <section className="agenda-day" key={day}>
              <h3>{dateLabel(day, locale, 'full')}</h3>
              {events.map((item) => (
                <article key={item.id} className="event-card">
                  <div className="time">
                    <time dateTime={item.startsAt}>{timeRange(item, locale)}</time>
                    <span>{t[item.kind]}</span>
                  </div>
                  <div className="event-content">
                    <h4>{item.name}</h4>
                    {item.location && <p>{item.location}</p>}
                    {item.description && <p className="event-description">{item.description}</p>}
                    {clashes.has(item.id) && <p className="warning">{t.overlap}</p>}
                    {item.hasBookings && (
                      <p className="meta">
                        <a href={'/' + locale + '/bookings'}>{t.booked} ↗</a>
                      </p>
                    )}
                  </div>
                  {editable && (
                    <div className="event-actions">
                      <button className="plain" onClick={() => setAction({ type: 'event', event: item })}>
                        {t.edit}
                      </button>
                      {!item.hasBookings && (
                        <button
                          className="plain remove"
                          onClick={() => setAction({ type: 'remove', event: item })}
                        >
                          {t.remove}
                        </button>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </section>
          ))}
        </section>
        <aside>
          <Calendar project={project} locale={locale} today={today} selected={selected} choose={selectDay} />
          <Essentials project={project} locale={locale} />
        </aside>
      </div>
      {action && (
        <Editor
          action={action}
          locale={locale}
          project={project}
          day={selected || project.weddingDate || today}
          close={() => setAction(undefined)}
          saved={saved}
        />
      )}
    </main>
  );
}
