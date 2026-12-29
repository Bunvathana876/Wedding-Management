import { ApiError, dateLabel, errorText, localTime, type Locale } from '../planning/model';
import { bookingLabels } from './labels';

export const pendingStatuses = ['REQUESTED', 'VERIFYING', 'OFFERED'] as const;
export const live = [...pendingStatuses, 'CONFIRMED'] as const;
export const closed = ['COMPLETED', 'EXPIRED', 'CANCELLED', 'REJECTED'] as const;
export type Status = (typeof live)[number] | (typeof closed)[number];
type Names = { locale: string; name: string }[];
export type Booking = {
  id: string;
  status: Status;
  slotOccupied?: boolean;
  startsAt: string;
  endsAt: string;
  agreedUsd: string | null;
  offerExpiresAt: string | null;
  confirmedAt: string | null;
  cancellations: {
    id: string;
    reason: string;
    requestedAt: string | null;
    decidedAt: string | null;
    decision: 'APPROVED' | 'REJECTED' | null;
    note: string | null;
  }[];
  service: Names;
  shop: Names;
  event: string;
  location: string | null;
  advertisedUsd: string;
  phone: string | null;
  reason: string | null;
  resource?: string;
  customerEmail?: string;
  history: { status: Status; at: string }[];
};
export type Resource = { id: string; name: string; shops: { shop_translations: Names } };
export type Blocks = {
  resources: Resource[];
  blocks: { id: string; resources: Resource; starts_at: string; ends_at: string; block_reason: string }[];
};
export type Submit = (path: string, data: object, message: string, method?: 'DELETE') => Promise<boolean>;
export function isPending(row: Booking) {
  return pendingStatuses.some((status) => status === row.status);
}
export function hasCancellation(row: Booking) {
  return row.cancellations.some((c) => c.decision === null);
}
export function nameOf(rows: Names, locale: Locale) {
  return rows.find((r) => r.locale === locale)?.name ?? rows[0]?.name;
}
export function stamp(iso: string, locale: Locale) {
  const local = localTime(iso);
  return dateLabel(local.slice(0, 10), locale) + ' · ' + local.slice(11);
}
export function interval(start: string, end: string, locale: Locale) {
  const same = localTime(start).slice(0, 10) === localTime(end).slice(0, 10);
  return stamp(start, locale) + ' – ' + (same ? localTime(end).slice(11) : stamp(end, locale));
}
export function message(error: unknown, locale: Locale) {
  const t = bookingLabels[locale];
  if (error instanceof ApiError) {
    if (error.message === 'EXPIRED') return t.expiredOffer;
    if (Object.hasOwn(t, error.message)) return t[error.message as keyof typeof t];
    if (error.status === 404) return t.missing;
    if (error.status === 400) return t.invalid;
  }
  return errorText(error, locale);
}
