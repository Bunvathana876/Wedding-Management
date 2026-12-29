import { SharedPlans } from '../coordination/sharing';
import { Overview } from './overview';
import { ArrowUpRight, CalendarPlus } from 'lucide-react';
import { office } from '../governance/labels';
import { useState, type FormEvent } from 'react';
import { copy } from '../copy';
import { labels } from './labels';
import {
  api,
  couple,
  dateLabel,
  numberLabel,
  errorText,
  type Locale,
  type Project,
  type Summary,
} from './model';

export function ProjectFields({ locale, project }: { locale: Locale; project?: Project }) {
  const t = labels[locale];
  return (
    <>
      <label>
        {copy[locale].name}
        <input name="name" required maxLength={120} pattern=".*\S.*" defaultValue={project?.name} />
      </label>
      {!project && <p className="hint">{t.namesHint}</p>}
      <div className="paired">
        <label>
          {t.partnerOne}
          <input name="partnerOne" maxLength={120} defaultValue={project?.partnerOne ?? ''} />
        </label>
        <label>
          {t.partnerTwo}
          <input name="partnerTwo" maxLength={120} defaultValue={project?.partnerTwo ?? ''} />
        </label>
      </div>
      <label>
        {t.date}
        <input
          type="date"
          min="1000-01-01"
          max="9999-12-31"
          name="weddingDate"
          defaultValue={project?.weddingDate ?? ''}
        />
      </label>
      {project && (
        <>
          <p className="hint">{t.moveHint}</p>
          <label>
            {t.location}
            <input name="location" maxLength={240} defaultValue={project.location ?? ''} />
          </label>
          <label>
            {t.notes}
            <textarea name="notes" maxLength={4000} defaultValue={project.notes ?? ''} />
          </label>
        </>
      )}
    </>
  );
}
export function projectFields(form: HTMLFormElement) {
  const data = Object.fromEntries(new FormData(form));
  return { ...data, weddingDate: data.weddingDate || null };
}

export function Projects({ locale, initial, name }: { locale: Locale; initial: Summary[]; name: string }) {
  const [items, setItems] = useState(initial);
  const [status, setStatus] = useState<'all' | Project['status']>('all');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const t = labels[locale],
    c = copy[locale];
  const shown = items.filter((item) => status === 'all' || item.status === status);
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setSaving(true);
    setError('');
    try {
      const created = await api<Project>('weddings', 'POST', projectFields(form));
      setItems([{ ...created, eventCount: 0, taskCount: 0, completedTasks: 0, guestCount: 0 }, ...items]);
      setStatus('all');
      form.reset();
      requestAnimationFrame(() => document.querySelector<HTMLAnchorElement>('.projects-list a')?.focus());
    } catch (e) {
      setError(errorText(e, locale));
    } finally {
      setSaving(false);
    }
  }
  return (
    <main className="planning projects">
      <Overview locale={locale} items={items} name={name} />
      <SharedPlans locale={locale} />
      <section className="all-projects">
        <h2>{c.weddings}</h2>
        {items.length > 0 && (
          <nav aria-label={t.filters} className="project-filters">
            {(['all', 'PLANNING', 'COMPLETED', 'ARCHIVED'] as const).map((key) => (
              <button key={key} aria-pressed={status === key} onClick={() => setStatus(key)}>
                {t[key]}
              </button>
            ))}
          </nav>
        )}
        <ul className="projects-list">
          {shown.map((item) => (
            <li key={item.id}>
              <a href={'/' + locale + '/weddings/' + item.id}>
                <div>
                  <span className="small-label">{t[item.status]}</span>
                  <h3>{item.name}</h3>
                  {couple(item) && <p>{couple(item)}</p>}
                  <div className="meta">
                    {item.weddingDate ? dateLabel(item.weddingDate, locale) : t.undated} ·{' '}
                    {numberLabel(item.eventCount, locale)} {item.eventCount === 1 ? t.event : t.events}
                  </div>
                  <div className="meta gov-prep">
                    {item.taskCount ? (
                      <>
                        {office[locale].progress} · {numberLabel(item.completedTasks, locale)}/
                        {numberLabel(item.taskCount, locale)} (
                        {numberLabel(Math.round((item.completedTasks * 100) / item.taskCount), locale)}%)
                      </>
                    ) : (
                      office[locale].noTasks
                    )}{' '}
                    · {office[locale].guests} {numberLabel(item.guestCount, locale)}
                  </div>
                  {item.taskCount > 0 && (
                    <progress
                      value={item.completedTasks}
                      max={item.taskCount}
                      aria-label={office[locale].progress}
                    />
                  )}
                </div>
                <span className="open-arrow" aria-hidden>
                  <ArrowUpRight />
                </span>
              </a>
            </li>
          ))}
        </ul>
        {!shown.length && (
          <div className="empty-plan">
            {!items.length && <img alt="" src="/wedding/rings.webp" />}
            <p>{items.length ? t.none : c.empty}</p>
          </div>
        )}
      </section>
      <form id="new-wedding" className="plan-form sheet create-project" onSubmit={create}>
        <h2>
          <CalendarPlus size={24} /> {t.newWedding}
        </h2>
        <ProjectFields locale={locale} />
        <button disabled={saving}>{c.create}</button>
        {error && <p role="alert">{error}</p>}
      </form>
    </main>
  );
}
