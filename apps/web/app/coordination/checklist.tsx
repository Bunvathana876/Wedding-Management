import { Bell, Check, Plus, RefreshCw } from 'lucide-react';
import { ShareChecklist } from './sharing';
import { Notice } from '../ui/primitives';
import { useState } from 'react';
import { coordination } from './labels';
import { Modal, ProjectHead, useSection, type Props, type ProjectView } from './common';
import { dateLabel, localDay, numberLabel, type Ceremony } from '../planning/model';
import { labels } from '../planning/labels';
import { interval } from '../booking/model';
import { copy } from '../copy';

const filters = ['all', 'OPEN', 'TODAY', 'UPCOMING', 'OVERDUE', 'COMPLETED'] as const;
type Filter = (typeof filters)[number];
type Task = {
  id: string;
  title: string;
  assignedTo: 'OWNER' | 'PARTNER' | null;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  status: 'UPCOMING' | 'TODAY' | 'OVERDUE' | 'LATER' | 'UNDATED' | 'COMPLETED';
  dueOn: string | null;
  completedAt: string | null;
  remindDays: number | null;
};
type Event = Pick<Ceremony, 'id' | 'kind' | 'name' | 'startsAt' | 'endsAt' | 'location'>;
export type ChecklistData = ProjectView & {
  share: { joined: boolean; partnerName: string | null; canEdit: boolean; expiresAt: string | null } | null;
  template: { title: string; dueOn: string }[];
  tasks: Task[];
  total: number;
  completed: number;
  percent: number;
  events: Event[];
};
type Action = { type: 'addTask' } | { type: 'editTask' | 'removeTask'; task: Task };
export function Checklist({ locale, id }: Props) {
  const t = coordination[locale],
    p = labels[locale];
  const [action, setAction] = useState<Action>();
  const { row, busy, feedback, error, send, editable, notice, clear, stale } = useSection<ChecklistData>(
    { locale, id },
    'checklist',
    !!action,
  );
  const [filter, setFilter] = useState<Filter>('all');
  const [timeline, setTimeline] = useState(false);
  const [hasDate, setHasDate] = useState(false);
  const task = action && 'task' in action ? action.task : undefined;
  const n = (value: number) => numberLabel(value, locale);
  function open(a?: Action) {
    clear();
    setAction(a);
    setHasDate(!!(a && 'task' in a && a.task.dueOn));
  }
  async function save(form: FormData) {
    const date = form.get('dueOn');
    const reminder = form.get('remindDays');
    const result =
      action?.type === 'removeTask'
        ? await send('/' + action.task.id, 'DELETE')
        : await send(task ? '/' + task.id : '', task ? 'PATCH' : 'POST', {
            title: form.get('title'),
            priority: form.get('priority'),
            assignedTo: form.get('assignedTo') || null,
            dueOn: date || null,
            remindDays: !date || reminder === 'off' ? null : Number(reminder),
          });
    if (result) {
      setAction(undefined);
      setFilter('all');
      if (!date && action?.type !== 'removeTask') setTimeline(false);
    }
  }
  function taskRow(item: Task) {
    return (
      <article id={'task-' + item.id} className={'task-row ' + item.status} key={item.id}>
        {editable && (
          <button
            aria-label={(item.completedAt ? t.reopen : t.complete) + ' · ' + item.title}
            className="task-check"
            aria-pressed={!!item.completedAt}
            disabled={busy}
            onClick={() => send('/' + item.id, 'PATCH', { completed: !item.completedAt })}
          >
            {item.completedAt && <Check size={19} />}
          </button>
        )}
        <div>
          <h3>{item.title}</h3>
          <div className="coord-actions">
            <span className={'coord-badge ' + item.priority}>{t[item.priority]}</span>
            {item.assignedTo && <span className="coord-badge">{t[item.assignedTo]}</span>}
            <span className="task-status">{t[item.status]}</span>
            {item.dueOn && item.remindDays !== null && !item.completedAt && (
              <span className="task-reminder">
                <Bell size={14} />{' '}
                {item.remindDays === 0
                  ? t.onDay
                  : item.remindDays === 1
                    ? t.oneDay
                    : n(item.remindDays) + ' ' + t.before}
              </span>
            )}
            {item.dueOn && !timeline && <time dateTime={item.dueOn}>{dateLabel(item.dueOn, locale)}</time>}
          </div>
        </div>
        {editable && (
          <div className="coord-actions">
            <button className="plain" disabled={busy} onClick={() => open({ type: 'editTask', task: item })}>
              {t.edit}
            </button>
            <button
              className="plain"
              disabled={busy}
              onClick={() => open({ type: 'removeTask', task: item })}
            >
              {t.remove}
            </button>
          </div>
        )}
      </article>
    );
  }
  const visible = row?.tasks.filter(
    (item) => filter === 'all' || (filter === 'OPEN' ? !item.completedAt : item.status === filter),
  );
  const days = new Map<string, { tasks: Task[]; events: Event[] }>();
  function group(day: string) {
    if (!days.has(day)) days.set(day, { tasks: [], events: [] });
    return days.get(day)!;
  }
  for (const item of row?.tasks ?? []) if (item.dueOn) group(item.dueOn).tasks.push(item);
  for (const item of row?.events ?? []) group(localDay(item.startsAt)).events.push(item);
  return (
    <main className="planning coord">
      <ProjectHead {...{ locale, id, row }} part="checklist">
        <button className="plain" onClick={() => window.location.reload()}>
          <RefreshCw size={16} /> {t.refresh}
        </button>
        {editable && (
          <button disabled={busy} onClick={() => open({ type: 'addTask' })}>
            <Plus size={18} /> {t.addTask}
          </button>
        )}
      </ProjectHead>
      {!action && feedback}
      {notice && <Notice>{notice}</Notice>}
      {row ? (
        <>
          <ShareChecklist row={row} locale={locale} busy={busy} send={send} />
          {editable && row.template.length > 0 && (
            <details className="sheet">
              <summary>{locale === 'en' ? 'Preview Khmer wedding-day tasks' : 'មើលកិច្ចការថ្ងៃមង្គលការខ្មែរ'}</summary>
              <ul>{row.template.map((item) => (
                <li key={item.title}>{item.title} · {dateLabel(item.dueOn, locale)}</li>
              ))}</ul>
              <button disabled={busy} onClick={() => send('/template', 'POST', {})}>
                {locale === 'en' ? 'Add these tasks' : 'បន្ថែមកិច្ចការទាំងនេះ'}
              </button>
            </details>
          )}
          <section className="task-progress">
            <div className="coord-line">
              <div>
                <h2>{t.progress}</h2>
                <span>
                  {n(row.completed)} / {n(row.total)} {t.done}
                </span>
              </div>
              <strong>{n(row.percent)}%</strong>
            </div>
            <progress aria-label={t.progress} value={row.percent} max={100} />
          </section>
          <div className="coord-line coord-tabs">
            <div className="project-filters">
              <button aria-pressed={!timeline} onClick={() => setTimeline(false)}>
                {t.tasks}
              </button>
              <button aria-pressed={timeline} onClick={() => setTimeline(true)}>
                {t.timeline}
              </button>
            </div>
            {timeline ? (
              <span className="meta">{p.timeZone}</span>
            ) : (
              <select
                aria-label={t.tasks}
                value={filter}
                onChange={(e) => setFilter(e.target.value as Filter)}
              >
                {filters.map((k) => (
                  <option key={k} value={k}>
                    {t[k]}
                  </option>
                ))}
              </select>
            )}
          </div>
          {!timeline ? (
            <section className="sheet task-list">
              {!visible?.length && <p>{row.tasks.length ? t.empty : t.emptyTasks}</p>}
              {visible?.map(taskRow)}
            </section>
          ) : (
            <div className="timeline">
              {!days.size && <p>{t.emptyTimeline}</p>}
              {Array.from(days.keys())
                .sort()
                .map((day) => {
                  const entries = days.get(day)!;
                  return (
                    <section key={day} className="time-day">
                      <h3>{dateLabel(day, locale, 'full')}</h3>
                      <div className="sheet">
                        {entries.tasks.map(taskRow)}
                        {entries.events.map((e) => (
                          <article key={e.id} className="coord-event">
                            <span className="small-label">
                              {p[e.kind]} · {interval(e.startsAt, e.endsAt, locale)}
                            </span>
                            <h3>{e.name}</h3>
                            {e.location && <div className="meta">{e.location}</div>}
                          </article>
                        ))}
                      </div>
                    </section>
                  );
                })}
              {row.access === 'OWNER' && <a href={'/' + locale + '/weddings/' + id}>{t.schedule} →</a>}
            </div>
          )}
          {action && (
            <Modal title={t[action.type]} close={() => open()} busy={busy}>
              <form
                className="plan-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void save(new FormData(e.currentTarget));
                }}
              >
                {action.type === 'removeTask' ? (
                  <p>{task?.title}</p>
                ) : (
                  <>
                    <label>
                      {t.title}
                      <input name="title" required maxLength={180} defaultValue={task?.title} />
                    </label>
                    <label>
                      {t.assignment}
                      <select name="assignedTo" defaultValue={task?.assignedTo || ''}>
                        <option value="">{t.unassigned}</option>
                        <option value="OWNER">{t.OWNER}</option>
                        {row.share?.joined && <option value="PARTNER">{t.PARTNER}</option>}
                      </select>
                    </label>
                    <div className="paired">
                      <label>
                        {t.due}
                        <input
                          type="date"
                          name="dueOn"
                          min="1000-01-01"
                          max="9999-12-31"
                          defaultValue={task?.dueOn ?? ''}
                          onChange={(e) => setHasDate(!!e.target.value)}
                        />
                      </label>
                      <label>
                        {t.priority}
                        <select name="priority" defaultValue={task?.priority ?? 'MEDIUM'}>
                          {(['HIGH', 'MEDIUM', 'LOW'] as const).map((k) => (
                            <option key={k} value={k}>
                              {t[k]}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label>
                      {t.reminder}
                      <select
                        name="remindDays"
                        disabled={!hasDate}
                        defaultValue={task?.dueOn ? (task.remindDays ?? 'off') : 7}
                      >
                        <option value="off">{t.off}</option>
                        <option value="0">{t.onDay}</option>
                        <option value="1">{t.oneDay}</option>
                        {[3, 7, 14].map((v) => (
                          <option key={v} value={v}>
                            {n(v)} {t.before}
                          </option>
                        ))}
                      </select>
                    </label>
                    <p className="hint">
                      {t.reminderHint} {p.timeZone}
                    </p>
                  </>
                )}
                {feedback}
                <div className="plan-actions">
                  <button className="plain" type="button" disabled={busy} onClick={() => open()}>
                    {t.cancel}
                  </button>
                  <button disabled={busy || stale} className={action.type === 'removeTask' ? 'danger' : ''}>
                    {action.type === 'removeTask' ? t.remove : t.save}
                  </button>
                </div>
              </form>
            </Modal>
          )}
        </>
      ) : (
        !error && <p>{copy[locale].loading}</p>
      )}
    </main>
  );
}
