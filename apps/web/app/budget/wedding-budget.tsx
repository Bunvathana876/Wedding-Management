import { PrintReport } from '../ui/print-report';
import { useEffect, useState } from 'react';
import { api, dateLabel, localDay, type Locale } from '../planning/model';
import { WeddingNav } from '../planning/wedding-nav';
import { labels } from '../planning/labels';
import { copy } from '../copy';
import { budgetLabels } from './labels';
import { nameOf } from '../booking/model';
import { bookingName, currency, failure, type Budget, type Action } from './model';
import { BudgetEditor } from './editor';

import { BackLink, Meter, Notice } from '../ui/primitives';
import { ChartPie, Wallet } from 'lucide-react';

function Spending({ budget, locale }: { budget: Budget; locale: Locale }) {
  const spent = Number(budget.spentUsd);
  if (!spent) return null;
  const rows = budget.allocations.filter((a) => Number(a.spentUsd) > 0);
  const colors = ['#164e3b', '#c6a76b', '#7e9c90', '#a65639', '#465f78'];
  const label = locale === 'en' ? 'Spending by category' : 'ចំណាយតាមប្រភេទ';
  let offset = 0;
  const slices = rows.map((row, i) => {
    const start = offset;
    offset += (Number(row.spentUsd) * 100) / spent;
    return colors[i % colors.length] + ' ' + start + '% ' + offset + '%';
  });
  return (
    <section className="spending">
      <h3>
        <ChartPie size={18} /> {label}
      </h3>
      <div>
        <span
          className="donut"
          aria-hidden
          style={{ background: 'conic-gradient(' + slices.join(',') + ')' }}
        />
        <ul>
          {rows.map((row, i) => (
            <li key={row.id}>
              <span>
                <i style={{ background: colors[i % colors.length] }} />
                {row.category}
              </span>
              <strong>
                {((Number(row.spentUsd) * 100) / spent).toLocaleString(locale === 'km' ? 'km-KH' : 'en-US', {
                  maximumFractionDigits: 1,
                })}
                %
              </strong>
            </li>
          ))}
        </ul>
      </div>
    </section>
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
  const back = <BackLink href={'/' + locale + '/weddings/' + encodeURIComponent(id)}>{t.back}</BackLink>;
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
      <WeddingNav id={id} locale={locale} current="budget" />
      <div className="budget-line budget-title">
        <div>
          <span className="small-label">{budget.name}</span>
          <h1>{t.title}</h1>
          <span className="meta">{t.private}</span>
        </div>
        <PrintReport locale={locale} title={budget.name + ' · ' + t.title}
          summary={[filter ? categories.get(filter) : t.all, t.total + ' · ' + (budget.totalUsd ? currency(budget.totalUsd) : t.unset),
            t.spent + ' · ' + currency(budget.spentUsd), t.due + ' · ' + currency(budget.outstandingUsd)].join(' · ')}
          headings={[p.date, t.category, t.spent]}
          rows={visible.map((e) => [dateLabel(e.spentOn, locale), (categories.get(e.allocationId) ?? '') + (e.deposit ? ' · ' + t.deposit : ''), currency(e.amountUsd)])} />
        {editable && hasTotal && (
          <button className="plain" onClick={() => open({ type: 'total' })}>
            {t.editTotal}
          </button>
        )}
      </div>
      {!editable && <p>{budget.status === 'ARCHIVED' ? p.archived : p.readOnly}</p>}
      {notice && <Notice className="budget-saved">{notice}</Notice>}
      {!hasTotal ? (
        <section className="budget-summary start-budget">
          <Wallet size={36} aria-hidden />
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
              <Meter value={Number(budget.spentUsd)} total={Number(budget.totalUsd)} />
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
      <section id="payments" className="sheet payment-tracker">
        <h2>{t.payments}</h2>
        <dl className="payment-totals">
          {[
            [t.spent, budget.spentUsd],
            [t.deposits, budget.depositsUsd],
            [t.due, budget.outstandingUsd],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{currency(value)}</dd>
            </div>
          ))}
        </dl>
        <p className="meta">{t.balanceHint}</p>
        {budget.bookings
          .filter((b) => b.status !== 'CANCELLED')
          .map((b) => (
            <div key={b.id} className="payment-row">
              <div>
                <strong>{nameOf(b.service, locale)}</strong>
                <div className="meta">
                  {nameOf(b.shop, locale)} · {b.event}
                </div>
              </div>
              <div>
                <span className="meta">
                  {t.paid} · {currency(b.paidUsd)} / {currency(b.agreedUsd)}
                </span>
                <Meter value={Number(b.paidUsd)} total={Number(b.agreedUsd)} />
              </div>
              <strong>
                {b.dueUsd !== '0.00'
                  ? t.due + ' · ' + currency(b.dueUsd)
                  : Number(b.paidUsd) > Number(b.agreedUsd)
                    ? t.overpaid
                    : t.settled}
              </strong>
              <details className="estimate">
                <summary>{locale === 'en' ? 'Invoice preview · Planning estimate' : 'មើលវិក្កយបត្រ · ការប៉ាន់ស្មាន'}</summary>
                <p>{dateLabel(localDay(b.startsAt), locale)} · {nameOf(b.shop, locale)}</p>
                <p>{t.agreed} · {currency(b.agreedUsd)}</p>
                <p>{t.deposits} · {currency((budget.expenses
                  .filter((e) => e.bookingId === b.id && e.deposit)
                  .reduce((sum, e) => sum + Math.round(Number(e.amountUsd) * 100), 0) / 100).toFixed(2))}</p>
                <p>{t.paid} · {currency(b.paidUsd)}</p>
                <p>{t.due} · {currency(b.dueUsd)}</p>
              </details>
            </div>
          ))}
      </section>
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
                <article id={'category-' + row.id} key={row.id} className={'budget-row' + (row.overSpent ? ' over' : '')}>
                  <div className="budget-line">
                    <h3>{row.category}</h3>
                    <span className="meta">
                      {t.planned} · {currency(row.amountUsd)}
                    </span>
                  </div>
                  <Meter value={Number(row.spentUsd)} total={Number(row.amountUsd)} />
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
            <Spending budget={budget} locale={locale} />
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
                    {row.deposit && <span className="deposit-label">{t.deposit}</span>}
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
