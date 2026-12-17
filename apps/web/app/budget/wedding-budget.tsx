import { useEffect, useState } from 'react';
import { api, dateLabel, type Locale } from '../planning/model';
import { labels } from '../planning/labels';
import { copy } from '../copy';
import { budgetLabels } from './labels';
import { bookingName, currency, failure, type Budget, type Action } from './model';
import { BudgetEditor } from './editor';

function Meter({ spent, limit }: { spent: string; limit: string }) {
  const percent =
    Number(limit) > 0 ? Math.min(100, (Number(spent) * 100) / Number(limit)) : Number(spent) > 0 ? 100 : 0;
  return (
    <div aria-hidden className="budget-meter">
      <span style={{ width: percent + '%' }} />
    </div>
  );
}
export function WeddingBudget({ id, locale }: { id: string; locale: Locale }) {
  const t = budgetLabels[locale],
    p = labels[locale];
  const path = 'weddings/' + encodeURIComponent(id) + '/budget';
  const [budget, setBudget] = useState<Budget>();
  const [action, setAction] = useState<Action>();
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('');
  useEffect(() => {
    let current = true;
    api<Budget>(path)
      .then((row) => {
        if (current) setBudget(row);
      })
      .catch((e) => {
        if (current) setError(failure(e, locale));
      });
    return () => {
      current = false;
    };
  }, [path, locale]);
  const back = (
    <a className="plan-back" href={'/' + locale + '/weddings/' + encodeURIComponent(id)}>
      ← {t.back}
    </a>
  );
  if (!budget)
    return (
      <main className="planning">
        {back}
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button onClick={() => window.location.reload()}>{t.reload}</button>
          </>
        ) : (
          <p role="status">{copy[locale].loading}</p>
        )}
      </main>
    );
  const editable = budget.status === 'PLANNING';
  const hasTotal = budget.totalUsd !== null;
  const categories = new Map(budget.allocations.map((a) => [a.id, a.category]));
  const services = new Map(budget.bookings.map((b) => [b.id, b]));
  const visible = budget.expenses.filter((e) => !filter || filter === e.allocationId);
  function open(next: Action) {
    setAction(next);
    setNotice('');
  }
  function saved(next: Budget) {
    setBudget(next);
    setAction(undefined);
    setNotice(t.saved);
    if (action?.type === 'expense' || !next.allocations.some((a) => a.id === filter)) setFilter('');
  }
  return (
    <main className="planning budget-page">
      <div className="budget-line">
        {back}
        <span className="meta">{t.private}</span>
      </div>
      <div className="budget-line budget-title">
        <div>
          <span className="small-label">{budget.name}</span>
          <h1>{t.title}</h1>
        </div>
        {editable && hasTotal && (
          <button className="plain" onClick={() => open({ type: 'total' })}>
            {t.editTotal}
          </button>
        )}
      </div>
      {!editable && <p>{budget.status === 'ARCHIVED' ? p.archived : p.readOnly}</p>}
      {notice && (
        <p role="status" className="budget-saved">
          {notice}
        </p>
      )}
      {!hasTotal ? (
        <section className="budget-summary start-budget">
          <span className="rings" aria-hidden />
          <h2>{editable ? t.set : t.unset}</h2>
          {editable && <p>{t.intro}</p>}
          {editable && <button onClick={() => open({ type: 'total' })}>{t.set}</button>}
        </section>
      ) : (
        <>
          <section className={'budget-summary' + (budget.overSpent ? ' over' : '')} aria-label={t.total}>
            <div className="budget-balance">
              <span>{budget.overSpent ? t.over : t.remaining}</span>
              <strong>{currency(budget.remainingUsd.replace(/^-/, ''))}</strong>
              <Meter spent={budget.spentUsd} limit={budget.totalUsd!} />
              <div className="budget-line">
                <span>
                  {t.spent} · {currency(budget.spentUsd)}
                </span>
                <span>
                  {t.total} · {currency(budget.totalUsd!)}
                </span>
              </div>
            </div>
            <dl>
              <div>
                <dt>{t.allocated}</dt>
                <dd>{currency(budget.allocatedUsd)}</dd>
              </div>
              <div>
                <dt>{budget.overAllocated ? t.exceeded : t.unallocated}</dt>
                <dd>{currency(budget.unallocatedUsd.replace(/^-/, ''))}</dd>
              </div>
            </dl>
          </section>
          {(budget.overAllocated || budget.overSpent) && (
            <section className="budget-warning" role="alert">
              {budget.overAllocated && <p>{t.tooMuch}</p>}
              {budget.overSpent && <p>{t.tooSpent}</p>}
            </section>
          )}
        </>
      )}
      <div className="budget-columns">
        <div>
          {hasTotal && (
            <section className="sheet budget-categories">
              <div className="budget-line">
                <h2>{t.categories}</h2>
                {editable && <button onClick={() => open({ type: 'category' })}>{t.addCategory}</button>}
              </div>
              {!budget.allocations.length && <p className="meta">{t.first}</p>}
              {budget.allocations.map((row) => (
                <article key={row.id} className={'budget-row' + (row.overSpent ? ' over' : '')}>
                  <div className="budget-line">
                    <h3>{row.category}</h3>
                    <span className="meta">
                      {t.planned} · {currency(row.amountUsd)}
                    </span>
                  </div>
                  <Meter spent={row.spentUsd} limit={row.amountUsd} />
                  <div className="budget-line meta">
                    <span>
                      {t.spent} · {currency(row.spentUsd)}
                    </span>
                    <span className="category-balance">
                      {row.overSpent ? t.exceeded : t.left} · {currency(row.remainingUsd.replace(/^-/, ''))}
                    </span>
                  </div>
                  {editable && (
                    <div className="budget-controls">
                      <button className="plain" onClick={() => open({ type: 'category', row })}>
                        {t.edit}
                      </button>
                      {row.spentUsd === '0.00' && (
                        <button className="plain" onClick={() => open({ type: 'removeCategory', row })}>
                          {t.remove}
                        </button>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </section>
          )}
          <section className="sheet agreed-summary">
            <h2>{t.agreed}</h2>
            <dl>
              <div>
                <dt>{t.confirmed}</dt>
                <dd>{currency(budget.confirmedUsd)}</dd>
              </div>
              <div>
                <dt>{t.completed}</dt>
                <dd>{currency(budget.completedUsd)}</dd>
              </div>
            </dl>
            <p className="meta">{t.separate}</p>
            <a href={'/' + locale + '/bookings'}>{t.view} →</a>
          </section>
        </div>
        {hasTotal && (
          <section className="sheet budget-expenses">
            <div className="budget-line">
              <h2>{t.expenses}</h2>
              {editable && budget.allocations.length > 0 && (
                <button onClick={() => open({ type: 'expense' })}>{t.addExpense}</button>
              )}
            </div>
            {budget.allocations.length > 0 && (
              <select aria-label={t.all} value={filter} onChange={(e) => setFilter(e.target.value)}>
                <option value="">{t.all}</option>
                {budget.allocations.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.category}
                  </option>
                ))}
              </select>
            )}
            {!visible.length && <p className="meta">{filter ? t.noMatches : t.noEntries}</p>}
            {visible.map((row) => {
              const service = row.bookingId ? services.get(row.bookingId) : undefined;
              return (
                <article className="budget-row" key={row.id}>
                  <div className="budget-line">
                    <h3>{row.note}</h3>
                    <b>{currency(row.amountUsd)}</b>
                  </div>
                  <p className="meta">
                    <time dateTime={row.spentOn}>{dateLabel(row.spentOn, locale)}</time> ·{' '}
                    {categories.get(row.allocationId)}
                  </p>
                  {service && <p className="expense-link">{bookingName(service, locale)}</p>}
                  {editable && (
                    <div className="budget-controls">
                      <button className="plain" onClick={() => open({ type: 'expense', row })}>
                        {t.edit}
                      </button>
                      <button className="plain" onClick={() => open({ type: 'removeExpense', row })}>
                        {t.remove}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        )}
      </div>
      {action && (
        <BudgetEditor
          {...{ action, locale, path, budget, filter, saved }}
          close={() => setAction(undefined)}
        />
      )}
    </main>
  );
}
