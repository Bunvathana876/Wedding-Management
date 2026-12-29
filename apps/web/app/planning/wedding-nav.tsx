import { CalendarDays, ListChecks, Users, Wallet } from 'lucide-react';
import { budgetLabels } from '../budget/labels';
import { coordination } from '../coordination/labels';
import type { Locale } from './model';

type Props = { locale: Locale; id: string; current: 'plan' | 'guests' | 'checklist' | 'budget' };

export function WeddingNav({ locale, id, current }: Props) {
  const t = coordination[locale];
  const path = '/' + locale + '/weddings/' + encodeURIComponent(id);
  const links = [
    ['plan', t.back, CalendarDays],
    ['guests', t.guests, Users],
    ['checklist', t.checklist, ListChecks],
    ['budget', budgetLabels[locale].title, Wallet],
  ] as const;
  return (
    <nav className="wedding-nav" aria-label={t.back}>
      {links.map(([key, label, Icon]) => (
        <a
          key={key}
          href={key === 'plan' ? path : path + '/' + key}
          aria-current={key === current ? 'page' : undefined}
        >
          <Icon size={18} aria-hidden />
          {label}
        </a>
      ))}
    </nav>
  );
}
