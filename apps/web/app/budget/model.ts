import { ApiError, errorText, type Locale, type Status } from '../planning/model';
import { nameOf, stamp } from '../booking/model';
import { bookingLabels } from '../booking/labels';
import { budgetLabels } from './labels';

export type Allocation = {
  id: string;
  category: string;
  amountUsd: string;
  spentUsd: string;
  remainingUsd: string;
  overSpent: boolean;
};
export type Expense = {
  id: string;
  allocationId: string;
  note: string;
  amountUsd: string;
  spentOn: string;
  bookingId: string | null;
  deposit: boolean;
};
type Names = { locale: string; name: string }[];
type Service = {
  id: string;
  event: string;
  startsAt: string;
  service: Names;
  shop: Names;
  agreedUsd: string;
  paidUsd: string;
  dueUsd: string;
  status: 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';
};
export type Budget = {
  name: string;
  revision: number;
  status: Status;
  totalUsd: string | null;
  depositsUsd: string;
  outstandingUsd: string;
  allocatedUsd: string;
  unallocatedUsd: string;
  spentUsd: string;
  remainingUsd: string;
  overAllocated: boolean;
  overSpent: boolean;
  confirmedUsd: string;
  completedUsd: string;
  allocations: Allocation[];
  expenses: Expense[];
  bookings: Service[];
};
export type Action =
  | { type: 'total' }
  | { type: 'category'; row?: Allocation }
  | { type: 'expense'; row?: Expense }
  | { type: 'removeCategory'; row: Allocation }
  | { type: 'removeExpense'; row: Expense };
export function currency(value: string) {
  const [whole, cents] = value.replace(/^-/, '').split('.');
  return (
    (value.startsWith('-') ? '−' : '') + 'USD ' + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + cents
  );
}
export function bookingName(b: Service, locale: Locale) {
  return [
    nameOf(b.service, locale),
    nameOf(b.shop, locale),
    b.event,
    stamp(b.startsAt, locale),
    currency(b.agreedUsd),
    bookingLabels[locale][b.status],
  ].join(' · ');
}
export function failure(e: unknown, locale: Locale) {
  const t = budgetLabels[locale];
  if (e instanceof ApiError) {
    if (Object.hasOwn(t, e.message)) return t[e.message as keyof typeof t];
    if (e.status === 400) return t.invalid;
  }
  return errorText(e, locale);
}
