import { budgetLabels } from '../budget/labels';
import { currency, type Budget } from '../budget/model';
import { coordination } from '../coordination/labels';
import type { GuestList } from '../coordination/guests';
import { Meter } from '../ui/primitives';
import { numberLabel, type Locale } from './model';

type Props = { locale: Locale; base: string; budget: Budget; counts: GuestList['counts'] };

function money(cents: bigint) {
  const digits = String(cents < 0 ? -cents : cents).padStart(3, '0');
  return currency((cents < 0 ? '-' : '') + digits.slice(0, -2) + '.' + digits.slice(-2));
}

function Forecast({ budget, locale }: Pick<Props, 'budget' | 'locale'>) {
  const b = budgetLabels[locale];
  const balance = BigInt(budget.remainingUsd.replace('.', '')) - BigInt(budget.outstandingUsd.replace('.', ''));
  return (
    <section className="sheet forecast">
      <h3>{locale === 'en' ? 'After outstanding payments' : 'បន្ទាប់ពីទូទាត់ប្រាក់នៅជំពាក់'}</h3>
      <dl className="payment-totals">
        <div><dt>{b.spent}</dt><dd>{currency(budget.spentUsd)}</dd></div>
        <div><dt>{b.due}</dt><dd>{currency(budget.outstandingUsd)}</dd></div>
        <div>
          <dt>{locale === 'en' ? 'Projected balance' : 'សមតុល្យរំពឹងទុក'}</dt>
          <dd className={balance < 0 ? 'warning' : ''}>{money(balance)}</dd>
        </div>
      </dl>
    </section>
  );
}

export function Insights({ locale, base, budget, counts }: Props) {
  const b = budgetLabels[locale], t = coordination[locale];
  const replies = ['ATTENDING', 'PENDING', 'DECLINED'] as const;
  const largest = budget.allocations.reduce((max, row) => Math.max(max, Number(row.spentUsd)), 0);
  return (
    <div className="insights">
      {budget.totalUsd !== null && <Forecast budget={budget} locale={locale} />}
      <section className="sheet">
        <h3>{b.categories} · {b.spent}</h3>
        {!budget.allocations.length && <a href={base + '/budget'}>{b.first}</a>}
        <table><tbody>
          {budget.allocations.map((row) => (
            <tr key={row.id}>
              <th scope="row">
                <a href={base + '/budget#category-' + row.id}>{row.category}</a>
                <Meter value={Number(row.spentUsd)} total={largest} />
              </th>
              <td>{currency(row.spentUsd)}</td>
            </tr>
          ))}
        </tbody></table>
      </section>
      <section className="sheet">
        <h3>{t.guests} · {numberLabel(counts.total, locale)}</h3>
        <div className="reply-bar" aria-hidden="true">
          {replies.map((key) => <span key={key} style={{ flex: counts[key] }} />)}
        </div>
        <table><tbody>
          {replies.map((key) => (
            <tr key={key}>
              <th scope="row"><a href={base + '/guests?reply=' + key}>{t[key]}</a></th>
              <td>{numberLabel(counts[key], locale)}</td>
            </tr>
          ))}
        </tbody></table>
      </section>
    </div>
  );
}
