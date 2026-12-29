import { CatalogPhoto } from '../catalog-photo';
import { useEffect, useState } from 'react';
import { type PackageDetail, money } from '../catalog-types';
import { copy } from '../copy';
import { labels } from '../planning/labels';
import { api, localTime, type Ceremony, type Locale, type Summary } from '../planning/model';
import { bookingLabels } from './labels';
import { interval, message, nameOf } from './model';

export function TimeFields({ locale, event }: { locale: Locale; event?: Ceremony }) {
  const t = labels[locale];
  const min = event ? localTime(event.startsAt) : undefined;
  const max = event ? localTime(event.endsAt) : undefined;
  return (
    <div className="paired">
      <label>
        {t.start}
        <input type="datetime-local" name="startsAt" required min={min} max={max} defaultValue={min} />
      </label>
      <label>
        {t.end}
        <input type="datetime-local" name="endsAt" required min={min} max={max} defaultValue={max} />
      </label>
    </div>
  );
}
export function times(form: FormData) {
  return { startsAt: form.get('startsAt') + '+07:00', endsAt: form.get('endsAt') + '+07:00' };
}

export function RequestForm({ locale, packageId }: { locale: Locale; packageId: string }) {
  const t = bookingLabels[locale],
    p = labels[locale];
  const [pkg, setPackage] = useState<PackageDetail>();
  const [projects, setProjects] = useState<Summary[]>([]);
  const [project, setProject] = useState('');
  const [events, setEvents] = useState<Ceremony[]>();
  const [eventId, setEvent] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    Promise.all([
      api<PackageDetail>('catalog/packages/' + encodeURIComponent(packageId)),
      api<Summary[]>('weddings'),
    ])
      .then(([service, all]) => {
        if (!current) return;
        const plans = all.filter((row) => row.status === 'PLANNING');
        setProjects(plans);
        setProject((plans.find((row) => row.eventCount) || plans[0])?.id || '');
        setPackage(service);
      })
      .catch((e) => {
        if (current) setError(message(e, locale));
      });
    return () => {
      current = false;
    };
  }, [packageId, locale]);
  useEffect(() => {
    if (!project) return;
    let current = true;
    api<Ceremony[]>('weddings/' + project + '/events')
      .then((rows) => {
        if (!current) return;
        const future = rows.filter((row) => Date.parse(row.endsAt) > Date.now());
        setEvents(future);
        setEvent(future[0]?.id || '');
      })
      .catch((e) => {
        if (current) setError(message(e, locale));
      });
    return () => {
      current = false;
    };
  }, [project, locale]);
  const selected = events?.find((e) => e.id === eventId);
  const alert = error && <p role="alert">{error}</p>;
  if (!pkg) return alert || <p role="status">{copy[locale].loading}</p>;
  return (
    <div className="request-layout">
      <section className="service-summary">
        {pkg.shops.shop_media[0] && <CatalogPhoto locale={locale} item={pkg.shops.shop_media[0]} />}
        <span className="small-label">{nameOf(pkg.shops.shop_translations, locale)}</span>
        <h2>{nameOf(pkg.package_translations, locale)}</h2>
        <p>
          {t.listed} · <strong>{money(pkg.advertised_usd)}</strong>
        </p>
        <p>{t.note}</p>
        <p className="meta">{t.pay}</p>
        <a href={'/' + locale + '/catalog/packages/' + pkg.id}>{t.service} ↗</a>
      </section>
      <section className="sheet">
        {!projects.length ? (
          <>
            <p>{t.noProject}</p>
            <a href={'/' + locale}>{t.home} →</a>
          </>
        ) : (
          <form
            className="plan-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy || !selected) return;
              const data = new FormData(e.currentTarget);
              setBusy(true);
              setError('');
              try {
                await api('bookings', 'POST', { eventId, packageId, ...times(data) });
                window.location.replace('/' + locale + '/bookings?view=pending');
              } catch (e) {
                setBusy(false);
                setError(message(e, locale));
              }
            }}
          >
            <label>
              {t.project}
              <select
                disabled={busy}
                value={project}
                name="project"
                onChange={(e) => {
                  setError('');
                  setEvents(undefined);
                  setEvent('');
                  setProject(e.target.value);
                }}
              >
                {projects.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </label>
            {!events ? (
              !error && <p role="status">{copy[locale].loading}</p>
            ) : !events.length ? (
              <>
                <p>{t.noEvent}</p>
                <a href={'/' + locale + '/weddings/' + project}>{t.schedule} →</a>
              </>
            ) : (
              <>
                <label>
                  {p.event}
                  <select
                    disabled={busy}
                    name="event"
                    value={eventId}
                    onChange={(e) => {
                      setEvent(e.target.value);
                      setError('');
                    }}
                  >
                    {events.map((event) => (
                      <option key={event.id} value={event.id}>
                        {event.name} · {interval(event.startsAt, event.endsAt, locale)}
                      </option>
                    ))}
                  </select>
                </label>
                {selected && (
                  <>
                    <p className="meta">
                      {interval(selected.startsAt, selected.endsAt, locale)}
                      {selected.location && ' · ' + selected.location}
                    </p>
                    <h3>{t.slot}</h3>
                    <p className="meta">
                      {t.window} {p.timeZone}
                    </p>
                    <TimeFields key={eventId} event={selected} locale={locale} />
                    <button disabled={busy}>{t.send}</button>
                  </>
                )}
              </>
            )}
            {alert}
          </form>
        )}
      </section>
    </div>
  );
}
