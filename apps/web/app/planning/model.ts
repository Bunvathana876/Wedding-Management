import { copy } from '../copy';
import { labels } from './labels';
export type Locale = keyof typeof labels;
export type Status = 'PLANNING' | 'COMPLETED' | 'ARCHIVED';
export type Project = {
  id: string;
  name: string;
  partnerOne: string | null;
  partnerTwo: string | null;
  weddingDate: string | null;
  location: string | null;
  notes: string | null;
  status: Status;
  revision: number;
};
export type Summary = Project & {
  eventCount: number;
  taskCount: number;
  completedTasks: number;
  guestCount: number;
};
export const kinds = ['CEREMONY', 'RECEPTION', 'PHOTO_SESSION', 'OTHER'] as const;
export type Ceremony = {
  id: string;
  name: string;
  kind: (typeof kinds)[number];
  startsAt: string;
  endsAt: string;
  description: string | null;
  location: string | null;
  scheduleLocked: boolean;
  hasBookings: boolean;
};
export type Plan = Project & { events: Ceremony[] };

export class ApiError extends Error {
  constructor(
    public status: number,
    code: string,
  ) {
    super(code);
  }
}
export function api<T>(
  path: string,
  method?: 'GET' | 'POST' | 'PATCH',
  data?: object,
  revision?: number,
): Promise<T>;
export function api<T = void>(
  path: string,
  method: 'DELETE',
  data?: undefined,
  revision?: number,
): Promise<T>;
export async function api(path: string, method = 'GET', data?: object, revision?: number): Promise<unknown> {
  const headers: Record<string, string> = {};
  if (data) headers['Content-Type'] = 'application/json';
  if (revision !== undefined) headers['If-Match'] = '"' + revision + '"';
  const res = await fetch('/api/' + path, {
    method,
    headers,
    body: data ? JSON.stringify(data) : undefined,
    cache: 'no-store',
  });
  if (!res.ok) {
    const error = await res.json().catch(() => null);
    throw new ApiError(res.status, error?.message ?? '');
  }
  return res.status === 204 ? undefined : res.json();
}
export function errorText(error: unknown, locale: Locale) {
  const t = labels[locale];
  if (error instanceof ApiError) {
    if (error.status === 401) return t.expired;
    if (error.status === 403) return t.noAccess;
    if (error.status === 404) return t.missing;
    if (Object.hasOwn(t, error.message)) return t[error.message as keyof typeof t];
  }
  return copy[locale].failed;
}

// Cambodia uses UTC+07:00. Keep wall times independent of the device timezone.
export function localTime(iso: string) {
  return new Date(Date.parse(iso) + 7 * 3600000).toISOString().slice(0, 16);
}
export function localDay(iso: string) {
  return localTime(iso).slice(0, 10);
}
// Chrome on some devices falls back to English for km-KH dates.
const months = {
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
  km: [
    'មករា',
    'កុម្ភៈ',
    'មីនា',
    'មេសា',
    'ឧសភា',
    'មិថុនា',
    'កក្កដា',
    'សីហា',
    'កញ្ញា',
    'តុលា',
    'វិច្ឆិកា',
    'ធ្នូ',
  ],
};
const weekdays = {
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  km: ['អាទិត្យ', 'ចន្ទ', 'អង្គារ', 'ពុធ', 'ព្រហស្បតិ៍', 'សុក្រ', 'សៅរ៍'],
};
export const shortDays = {
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  km: ['អា', 'ច', 'អ', 'ព', 'ព្រ', 'សុ', 'ស'],
};
export function numberLabel(number: number, locale: Locale) {
  return locale === 'km'
    ? String(number).replace(/\d/g, (digit) => '០១២៣៤៥៦៧៨៩'[Number(digit)])
    : String(number);
}
export function dateLabel(day: string, locale: Locale, format: 'full' | 'month' | 'date' = 'date') {
  const date = new Date(day + 'T00:00Z');
  const year = numberLabel(date.getUTCFullYear(), locale);
  const month = months[locale][date.getUTCMonth()];
  const dateNumber = numberLabel(date.getUTCDate(), locale);
  const weekday = weekdays[locale][date.getUTCDay()];
  if (format === 'month') return month + ' ' + year;
  if (locale === 'km')
    return (
      (format === 'full' ? 'ថ្ងៃ' + weekday + ' ' : '') +
      'ថ្ងៃទី' +
      dateNumber +
      ' ខែ' +
      month +
      ' ឆ្នាំ' +
      year
    );
  return (format === 'full' ? weekday + ', ' : '') + dateNumber + ' ' + month + ' ' + year;
}
export function dayCount(day: string, today: string, locale: Locale) {
  const t = labels[locale];
  const days = (Date.parse(day) - Date.parse(today)) / 86400000;
  if (days < 0) return t.past;
  if (days === 0) return t.dateToday;
  return numberLabel(days, locale) + ' ' + (days === 1 ? t.day : t.days);
}
export function couple(project: Project) {
  return [project.partnerOne, project.partnerTwo].filter(Boolean).join(' & ');
}
