import { CalendarPlus } from 'lucide-react';
import type { Ceremony, Locale } from '../planning/model';

// Fold at 75 UTF-8 bytes without splitting Khmer characters.
function calendarText(field: string, text: string) {
  const escaped = text.replace(/[\\;,]/g, '\\$&').replace(/\r\n?|\n/g, '\\n');
  const encoder = new TextEncoder();
  let line = field + ':',
    size = line.length;
  for (const char of escaped) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > 75) {
      line += '\r\n ';
      size = 1;
    }
    line += char;
    size += bytes;
  }
  return line;
}

function utc(date: Date) {
  return date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
}

type CalendarItem = { name: string; location: string | null } & (
  { date: string } | Pick<Ceremony, 'id' | 'startsAt' | 'endsAt'>
);

export function downloadCalendar(filename: string, items: CalendarItem[]) {
  const stamp = utc(new Date());
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Wedding Management//Wedding Calendar//EN'];
  for (const item of items) {
    lines.push('BEGIN:VEVENT', 'UID:' + ('date' in item ? crypto.randomUUID() : item.id), 'DTSTAMP:' + stamp);
    if ('date' in item) {
      lines.push('DTSTART;VALUE=DATE:' + item.date.replaceAll('-', ''));
    } else {
      lines.push('DTSTART:' + utc(new Date(item.startsAt)), 'DTEND:' + utc(new Date(item.endsAt)));
    }
    lines.push(calendarText('SUMMARY', item.name));
    if (item.location) lines.push(calendarText('LOCATION', item.location));
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR', '');
  const link = document.createElement('a');
  link.download = filename + '.ics';
  link.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' }));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

type Props = { locale: Locale; date: string; title: string; location: string | null };

export function SaveDate({ locale, date, title, location }: Props) {
  function download() {
    downloadCalendar('wedding-' + date, [{ date, name: title, location }]);
  }
  return (
    <button className="save-date" type="button" onClick={download}>
      <CalendarPlus size={18} /> {locale === 'en' ? 'Add to calendar' : 'បន្ថែមទៅប្រតិទិន'}
    </button>
  );
}
