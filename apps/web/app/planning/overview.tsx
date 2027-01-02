import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  CalendarClock,
  ChevronRight,
  ListChecks,
  CalendarCheck,
  MapPin,
  Users,
  Wallet,
  Clock3,
} from 'lucide-react';
import { api, localDay, dayCount, dateLabel, numberLabel, type Locale, type Summary } from './model';
import { copy } from '../copy';
import { labels } from './labels';
import { coordination } from '../coordination/labels';
import { bookingLabels } from '../booking/labels';
import { budgetLabels } from '../budget/labels';
import { currency, type Budget } from '../budget/model';
import { hasCancellation, interval, isPending, nameOf, type Booking } from '../booking/model';
import { BookingStatus, useCustomerBookingUpdates } from '../booking/status';
import type { GuestList } from '../coordination/guests';
import type { ChecklistData } from '../coordination/checklist';
import { RecentNotices } from '../coordination/inbox';
import { Meter, Loading } from '../ui/primitives';
import { Insights } from './insights';
import { SaveDate } from '../ui/save-date';

type OverviewData = { budget: Budget; guests: GuestList; plan: ChecklistData };

function WeddingSummary({
  locale,
  project,
}: {
  locale: Locale;
  project: Summary;
}) {
  const [data, setData] = useState<OverviewData>();
  const [attempt, retry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(Date.now);
  const path = 'weddings/' + project.id,
    base = '/' + locale + '/' + path;
  const en = locale === 'en',
    t = coordination[locale],
    b = budgetLabels[locale],
    p = labels[locale];
  const n = (v: number) => numberLabel(v, locale);
  useEffect(() => {
    let active = true;
    Promise.all([
      api<Budget>(path + '/budget'),
      api<GuestList>(path + '/guests'),
      api<ChecklistData>(path + '/tasks'),
    ])
      .then(([budget, guests, plan]) => {
        if (active) setData({ budget, guests, plan });
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [path, attempt]);
  const date = project.weddingDate;
  const today = localDay(new Date(now).toISOString());
  const events = data?.plan.events.filter((e) => Date.parse(e.endsAt) > now).slice(0, 3);
  const tasks = data?.plan.tasks
    .filter((task) => !task.completedAt && task.dueOn)
    .sort((a, b) => a.dueOn!.localeCompare(b.dueOn!))
    .slice(0, 3);
  const budget = data?.budget;
  const counts = data?.guests.counts;
  const overdue = tasks?.find((task) => task.dueOn! < today);
  const unseated = data?.guests.guests.filter((g) => g.response === 'ATTENDING' && !g.tableId).length;
  const action = overdue
    ? { href: '/checklist#task-' + overdue.id, label: t.OVERDUE + ' · ' + overdue.title }
    : unseated
      ? { href: '/guests#seating', label: t.seating + ' · ' + t.unseated + ' ' + n(unseated) }
      : counts?.PENDING
        ? { href: '/guests?reply=PENDING', label: t.guests + ' · ' + t.PENDING + ' ' + n(counts.PENDING) }
        : null;
  return (
    <>
      <div className="countdown">
        <div>
          <div className="date-details">
            <span>
              <CalendarDays size={18} /> {date ? dateLabel(date, locale) : project.status === 'PLANNING' ? (
                <a href={base}>{en ? 'Set wedding date' : 'កំណត់ថ្ងៃរៀបការ'}</a>
              ) : p.undated}
            </span>
            {project.location && (
              <span>
                <MapPin size={18} />
                {project.location}
              </span>
            )}
          </div>
          <h2>{project.name}</h2>
          <div className="date-actions">
            <a href={base}>
              {t.back} <ArrowRight size={17} />
            </a>
            {date && project.status === 'PLANNING' && (
              <SaveDate locale={locale} date={date} title={project.name} location={project.location} />
            )}
          </div>
        </div>
        {date && project.status === 'PLANNING' && <strong>{dayCount(date, today, locale)}</strong>}
      </div>
      {failed ? (
        <div role="alert">
          {copy[locale].failed}
          <button onClick={() => { setFailed(false); retry(attempt + 1); }}>
            {en ? 'Retry' : 'ព្យាយាមម្ដងទៀត'}
          </button>
        </div>
      ) : data && budget && counts ? (
        <>
          {action && project.status === 'PLANNING' && (
            <a className="next-action" href={base + action.href}>
              <strong>{en ? 'Next action' : 'សកម្មភាពបន្ទាប់'}</strong>
              {action.label} <ArrowRight size={18} aria-hidden />
            </a>
          )}
          <div className="overview-metrics">
            <a href={base + '/checklist'}>
              <span>
                <ListChecks />
                {en ? 'Tasks completed' : 'កិច្ចការបានបញ្ចប់'}
              </span>
              {data.plan.total === 0 ? (
                <span>{project.status !== 'PLANNING' ? n(0) : en ? 'Add your first task' : 'បន្ថែមកិច្ចការដំបូង'}</span>
              ) : (
                <>
                  <strong>{n(data.plan.percent)}%</strong>
                  <Meter value={data.plan.completed} total={data.plan.total} />
                  <span>{n(data.plan.completed)} / {n(data.plan.total)} {t.done}</span>
                </>
              )}
            </a>
            <a href={base + '/budget'}>
              <span>
                <Wallet />
                {b.title}
              </span>
              {budget.totalUsd === null ? (
                <span className="budget-unset">{project.status === 'PLANNING' ? b.set : b.unset}</span>
              ) : (
                <>
                  <strong className={budget.overSpent ? 'warning' : ''}>
                    {currency(budget.remainingUsd.replace(/^-/, ''))}
                  </strong>
                  <Meter value={Number(budget.spentUsd)} total={Number(budget.totalUsd)} />
                  <span>
                    {budget.overSpent ? b.over : b.remaining} · {b.total} {currency(budget.totalUsd)}
                  </span>
                </>
              )}
            </a>
            <a href={base + '/guests'}>
              <span>
                <Users />
                {t.guests}
              </span>
              <strong>
                {n(counts.ATTENDING)} / {n(counts.total)} <small>{t.ATTENDING}</small>
              </strong>
              <Meter value={counts.ATTENDING} total={counts.total} />
              <span>
                {t.PENDING} {n(counts.PENDING)} · {t.DECLINED} {n(counts.DECLINED)}
              </span>
            </a>
            <a href={base + '/budget#payments'}>
              <span><CalendarCheck />{en ? 'Confirmed services' : 'សេវាបានបញ្ជាក់'}</span>
              <strong>{n(budget.bookings.filter((row) => row.status === 'CONFIRMED').length)}</strong>
              <span>{b.payments}</span>
            </a>
          </div>
          <Insights locale={locale} base={base} budget={budget} counts={counts} />
          <div className="overview-next">
            <section>
              <h3>
                <CalendarDays size={18} />
                {en ? 'Upcoming events' : 'កម្មវិធីខាងមុខ'}
              </h3>
              {!events?.length && <p>{en ? 'No upcoming events.' : 'មិនទាន់មានកម្មវិធីខាងមុខ។'}</p>}
              {events?.map((e) => (
                <a className="next-item" href={base} key={e.id}>
                  <strong>{e.name}</strong>
                  <span>{interval(e.startsAt, e.endsAt, locale)}</span>
                  {e.location && <span>{e.location}</span>}
                </a>
              ))}
            </section>
            <section>
              <h3>
                <Clock3 size={18} />
                {en ? 'Tasks due' : 'កិច្ចការត្រូវធ្វើ'}
              </h3>
              {!tasks?.length && (
                <p>{en ? 'No open tasks with a due date.' : 'មិនមានកិច្ចការដែលមានថ្ងៃកំណត់ទេ។'}</p>
              )}
              {tasks?.map((task) => (
                <a className="next-item" href={base + '/checklist'} key={task.id}>
                  <strong>{task.title}</strong>
                  <span className={task.status === 'OVERDUE' ? 'warning' : ''}>
                    {task.status === 'OVERDUE' && t.OVERDUE + ' · '}
                    {dateLabel(task.dueOn!, locale)} · {t[task.priority]}
                  </span>
                </a>
              ))}
            </section>
            <RecentNotices locale={locale} weddingId={project.id} />
          </div>
        </>
      ) : (
        <Loading locale={locale} />
      )}
    </>
  );
}

function PendingBookings({ locale, rows, multiple }: { locale: Locale; rows: Booking[]; multiple: boolean }) {
  const t = bookingLabels[locale];
  const href = '/' + locale + '/bookings?view=pending';
  return (
    <section className="pending-bookings" aria-labelledby="pending-heading">
      <div className="pending-header">
        <h2 id="pending-heading">
          {t.pendingBookings} <span>{numberLabel(rows.length, locale)}</span>
        </h2>
        {multiple && <span className="meta">{t.acrossWeddings}</span>}
        <a href={href}>
          {t.viewAll} <ArrowRight size={17} aria-hidden />
        </a>
      </div>
      <ul>
        {rows.slice(0, 3).map((row) => (
          <li key={row.id}>
            <a className="pending-service" href={href + '#booking-' + row.id}>
              <span>
                <strong>{nameOf(row.service, locale)}</strong>
                <span className="meta">{nameOf(row.shop, locale)}</span>
              </span>
              <span>
                {row.event}
                <span className="meta">{interval(row.startsAt, row.endsAt, locale)}</span>
              </span>
              <BookingStatus row={row} locale={locale} />
              <ChevronRight size={18} aria-hidden />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Overview({ locale, items, name }: { locale: Locale; items: Summary[]; name: string }) {
  const [selected, setSelected] = useState('');
  const [bookings, setBookings] = useState<Booking[]>();
  const error = useCustomerBookingUpdates(locale, setBookings, true, true);
  const project =
    items.find((item) => item.id === selected) ??
    items.find((item) => item.status === 'PLANNING') ??
    items[0];
  const en = locale === 'en',
    b = bookingLabels[locale];
  const pending = bookings?.filter(isPending);
  const cancellations = bookings?.filter(hasCancellation);
  const pendingList = !!pending?.length && (
    <PendingBookings locale={locale} rows={pending} multiple={items.length > 1} />
  );
  return (
    <section className="overview">
      <div className="welcome">
        <h1>
          {en ? 'Welcome, ' : 'សូមស្វាគមន៍ '}
          {name}
        </h1>
        {items.length > 1 && (
          <select aria-label={b.project} value={project.id} onChange={(e) => setSelected(e.target.value)}>
            {items.map((item) => (
              <option value={item.id} key={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        )}
      </div>
      {project && <WeddingSummary locale={locale} key={project.id} project={project} />}
      {error && <p role="alert">{error} <button onClick={() => location.reload()}>
        {en ? 'Retry' : 'ព្យាយាមម្ដងទៀត'}
      </button></p>}
      {pendingList}
      <div className="shortcuts">
        {pending?.length === 0 && (
          <a href={'/' + locale + '/bookings?view=pending'}>
            <CalendarClock size={18} />
            {b.pendingBookings} · {numberLabel(0, locale)}
          </a>
        )}
        {!!cancellations?.length && (
          <a href={'/' + locale + '/bookings'}>
            <Clock3 size={18} />
            {b.awaitingReview} · {numberLabel(cancellations.length, locale)}
          </a>
        )}
        <a href={'/' + locale + '/catalog?view=packages'}>
          {b.browse} <ArrowRight size={17} />
        </a>
        <a href="#new-wedding">
          {labels[locale].newWedding} <ArrowRight size={17} />
        </a>
      </div>
    </section>
  );
}
