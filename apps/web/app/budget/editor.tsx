import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, ApiError, localDay, type Locale } from '../planning/model';
import { budgetLabels } from './labels';
import { bookingName, currency, failure, type Action, type Budget } from './model';

type Props = {
  locale: Locale;
  path: string;
  budget: Budget;
  action: Action;
  filter: string;
  close: () => void;
  saved: (row: Budget) => void;
};
export function BudgetEditor({ locale, path, budget, action, filter, close, saved }: Props) {
  const t = budgetLabels[locale];
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const deleting = action.type === 'removeCategory' || action.type === 'removeExpense';
  const heading =
    action.type === 'total'
      ? budget.totalUsd === null
        ? t.set
        : t.editTotal
      : action.type === 'category'
        ? action.row
          ? t.editCategory
          : t.addCategory
        : action.type === 'expense'
          ? action.row
            ? t.editExpense
            : t.addExpense
          : t[action.type];
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || stale) return;
    setBusy(true);
    setError('');
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      let next: Budget;
      if (action.type === 'removeCategory' || action.type === 'removeExpense') {
        const route = action.type === 'removeCategory' ? '/allocations/' : '/expenses/';
        next = await api<Budget>(path + route + action.row.id, 'DELETE', undefined, budget.revision);
      } else if (action.type === 'total') {
        next = await api<Budget>(path, 'PATCH', data, budget.revision);
      } else {
        const route = action.type === 'category' ? '/allocations' : '/expenses';
        const body =
          action.type === 'expense'
            ? { ...data, deposit: data.deposit === 'on', bookingId: data.bookingId || null }
            : data;
        next = await api<Budget>(
          path + route + (action.row ? '/' + action.row.id : ''),
          action.row ? 'PATCH' : 'POST',
          body,
          budget.revision,
        );
      }
      saved(next);
    } catch (e) {
      setError(failure(e, locale));
      if (e instanceof ApiError && ['STALE_PROJECT', 'READ_ONLY', 'INVALID_BOOKING'].includes(e.message))
        setStale(true);
      setBusy(false);
    }
  }
  const amount = (label: string, name: string, value?: string | null) => (
    <label>
      {label} (USD)
      <input
        type="number"
        name={name}
        defaultValue={value ?? ''}
        required
        step="0.01"
        min={action.type === 'expense' ? '0.01' : '0'}
        max="9999999999.99"
        inputMode="decimal"
      />
    </label>
  );
  const entry = action.type === 'expense' ? action.row : undefined;
  return (
    <dialog
      ref={ref}
      aria-labelledby="budget-heading"
      className="planner-dialog budget-dialog"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form className="plan-form" onSubmit={save}>
        <h2 id="budget-heading">{heading}</h2>
        {action.type === 'total' && amount(t.total, 'totalUsd', budget.totalUsd)}
        {action.type === 'category' && (
          <>
            <label>
              {t.categoryName}
              <input name="category" required maxLength={100} defaultValue={action.row?.category} />
            </label>
            {amount(t.planned, 'amountUsd', action.row?.amountUsd)}
          </>
        )}
        {action.type === 'expense' && (
          <>
            <label>
              {t.description}
              <input name="note" required maxLength={500} defaultValue={entry?.note} />
            </label>
            <label>
              {t.category}
              <select
                name="allocationId"
                required
                defaultValue={entry?.allocationId || filter || budget.allocations[0]?.id}
              >
                {budget.allocations.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.category}
                  </option>
                ))}
              </select>
            </label>
            <div className="paired">
              {amount(t.amount, 'amountUsd', entry?.amountUsd)}
              <label>
                {t.date}
                <input
                  type="date"
                  name="spentOn"
                  min="1000-01-01"
                  max="9999-12-31"
                  required
                  defaultValue={entry?.spentOn || localDay(new Date().toISOString())}
                />
              </label>
            </div>
            <label>
              {t.link}
              <select name="bookingId" defaultValue={entry?.bookingId || ''}>
                <option value="">{t.noLink}</option>
                {budget.bookings
                  .filter((b) => b.status !== 'CANCELLED' || b.id === entry?.bookingId)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {bookingName(b, locale)}
                    </option>
                  ))}
              </select>
            </label>
            <label className="deposit-check">
              <input type="checkbox" name="deposit" defaultChecked={entry?.deposit} />
              {t.deposit}
            </label>
            <p className="hint">{t.balanceHint}</p>
          </>
        )}
        {deleting && (
          <>
            <p>
              {action.type === 'removeCategory' ? action.row.category : action.row.note} ·{' '}
              {currency(action.row.amountUsd)}
            </p>
            <p>{t.removeHint}</p>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="plan-actions">
          <button className="plain" type="button" disabled={busy} onClick={close}>
            {t.cancel}
          </button>
          {stale ? (
            <button type="button" onClick={() => window.location.reload()}>
              {t.reload}
            </button>
          ) : (
            <button type="submit" className={deleting ? 'danger' : ''} disabled={busy}>
              {deleting ? t.remove : t.save}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
