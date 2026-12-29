import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { labels } from './labels';
import { dateLabel, localDay, shortDays, numberLabel, type Locale, type Plan, type Ceremony } from './model';

export function takesPlaceOn(event: Ceremony, day: string) {
  const start = Date.parse(day + 'T00:00:00+07:00');
  return Date.parse(event.startsAt) < start + 86400000 && Date.parse(event.endsAt) > start;
}
type CalendarProps = {
  project: Plan;
  locale: Locale;
  today: string;
  selected: string;
  choose: (day: string) => void;
};
export function Calendar({ project, locale, today, selected, choose }: CalendarProps) {
  const t = labels[locale];
  const firstEvent = project.events[0];
  const initialDay = selected || project.weddingDate || (firstEvent ? localDay(firstEvent.startsAt) : today);
  const [month, setMonth] = useState(initialDay.slice(0, 7));
  const first = new Date(month + '-01T00:00:00Z');
  const year = first.getUTCFullYear(),
    index = first.getUTCMonth();
  const total = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
  const weekdays = shortDays[locale];
  function shift(by: number) {
    setMonth(new Date(Date.UTC(year, index + by, 1)).toISOString().slice(0, 7));
  }
  return (
    <section className="calendar sheet">
      <div className="month-row">
        <button
          className="plain"
          disabled={month === '1000-01'}
          aria-label={t.previous}
          onClick={() => shift(-1)}
        >
          <ChevronLeft size={20} />
        </button>
        <h3 aria-live="polite">{dateLabel(month + '-01', locale, 'month')}</h3>
        <button className="plain" disabled={month === '9999-12'} aria-label={t.next} onClick={() => shift(1)}>
          <ChevronRight size={20} />
        </button>
      </div>
      <div className="month-grid">
        {weekdays.map((label) => (
          <span className="weekday" key={label}>
            {label}
          </span>
        ))}
        {Array.from({ length: total }, (_, i) => {
          const day = month + '-' + String(i + 1).padStart(2, '0');
          const wedding = day === project.weddingDate;
          const hasEvent = project.events.some((event) => takesPlaceOn(event, day));
          return (
            <button
              type="button"
              key={day}
              data-day={day}
              className={[wedding ? 'big-day' : '', hasEvent ? 'has-event' : ''].join(' ')}
              style={i === 0 ? { gridColumnStart: first.getUTCDay() + 1 } : undefined}
              aria-pressed={day === selected}
              aria-current={day === today ? 'date' : undefined}
              aria-label={[dateLabel(day, locale), wedding && t.weddingDay, hasEvent && t.datesWithEvents]
                .filter(Boolean)
                .join(', ')}
              onClick={() => choose(day === selected ? '' : day)}
            >
              {numberLabel(i + 1, locale)}
            </button>
          );
        })}
      </div>
      <div className="legend">
        <span>{t.weddingDay}</span>
        <span>{t.datesWithEvents}</span>
      </div>
    </section>
  );
}

export function Essentials({ project, locale }: { project: Plan; locale: Locale }) {
  const t = labels[locale];
  const checks: Array<[string, boolean]> = [
    [t.couple, !!(project.partnerOne && project.partnerTwo)],
    [t.date, !!project.weddingDate],
    [t.firstEvent, project.events.length > 0],
  ];
  const count = checks.filter(([, done]) => done).length;
  return (
    <section className="essentials sheet">
      <div className="month-row">
        <h3>{t.progress}</h3>
        <strong>
          {numberLabel(count, locale)}/{numberLabel(checks.length, locale)}
        </strong>
      </div>
      <progress aria-label={t.progress} value={count} max={checks.length} />
      {checks.map(([name, done]) => (
        <div key={name}>
          <span className={done ? 'checked' : 'unchecked'}>{done ? '✓' : '○'}</span>
          {name}
        </div>
      ))}
    </section>
  );
}
