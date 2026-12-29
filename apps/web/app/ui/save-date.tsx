import { CalendarPlus } from 'lucide-react';
import type { Locale } from '../planning/model';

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

type Props = { locale: Locale; date: string; title: string; location: string | null };

export function SaveDate({ locale, date, title, location }: Props) {
  function download() {
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Wedding Management//Wedding Date//EN',
      'BEGIN:VEVENT',
      'UID:' + crypto.randomUUID(),
      'DTSTAMP:' +
        new Date()
          .toISOString()
          .replace(/[-:]/g, '')
          .replace(/\.\d{3}Z$/, 'Z'),
      'DTSTART;VALUE=DATE:' + date.replaceAll('-', ''),
      calendarText('SUMMARY', title),
      ...(location ? [calendarText('LOCATION', location)] : []),
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ];
    const link = document.createElement('a');
    link.download = 'wedding-' + date + '.ics';
    link.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(lines.join('\r\n'));
    link.click();
  }
  return (
    <button className="save-date" type="button" onClick={download}>
      <CalendarPlus size={18} /> {locale === 'en' ? 'Add to calendar' : 'បន្ថែមទៅប្រតិទិន'}
    </button>
  );
}
