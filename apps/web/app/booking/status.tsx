import { useEffect, useState } from 'react';
import { CircleCheck, CircleDashed, Hourglass } from 'lucide-react';
import { api, ApiError, type Locale } from '../planning/model';
import { bookingLabels } from './labels';
import { isPending, message, type Booking } from './model';

export function BookingStatus({ row, locale }: { row: Booking; locale: Locale }) {
  const t = bookingLabels[locale];
  const confirmed = row.status === 'CONFIRMED' || row.status === 'COMPLETED';
  const Icon = confirmed ? CircleCheck : isPending(row) ? Hourglass : CircleDashed;
  return (
    <span className={'booking-status ' + row.status}>
      <Icon size={16} aria-hidden /> {row.slotOccupied ? t.occupied : t[row.status]}
    </span>
  );
}

// Stop background reads during a booking action so an old response cannot undo its result.
export function useCustomerBookingUpdates(
  locale: Locale,
  setRows: (rows: Booking[] | undefined) => void,
  enabled: boolean,
  initialLoad = false,
) {
  const [error, setError] = useState('');
  useEffect(() => {
    if (!enabled) {
      setError('');
      return;
    }
    let sequence = 0;
    async function update() {
      if (document.hidden) return;
      const ticket = ++sequence;
      try {
        const rows = await api<Booking[]>('bookings');
        if (ticket !== sequence) return;
        setRows(rows);
        setError('');
      } catch (e) {
        if (ticket !== sequence) return;
        if (e instanceof ApiError && [401, 403].includes(e.status)) setRows(undefined);
        setError(message(e, locale));
      }
    }
    if (initialLoad) void update();
    const timer = setInterval(update, 60000);
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      sequence++;
      clearInterval(timer);
      window.removeEventListener('focus', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [enabled, initialLoad, locale, setRows]);
  return enabled ? error : '';
}
