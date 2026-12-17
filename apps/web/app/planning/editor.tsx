import { useEffect, useRef, useState, type FormEvent } from 'react';
import { copy } from '../copy';
import { labels } from './labels';
import { projectFields, ProjectFields } from './projects';
import { api, ApiError, errorText, localTime, kinds, type Locale, type Plan, type Ceremony } from './model';

export type Action =
  | { type: 'project' | 'complete' | 'archive' | 'restore' | 'reopen' }
  | { type: 'event'; event?: Ceremony }
  | { type: 'remove'; event: Ceremony };
type Props = {
  action: Action;
  project: Plan;
  locale: Locale;
  day: string;
  close: () => void;
  saved: (message: string) => void;
};
function EventFields({
  locale,
  project,
  event,
  day,
}: {
  locale: Locale;
  project: Plan;
  event?: Ceremony;
  day: string;
}) {
  const t = labels[locale];
  const start = event ? localTime(event.startsAt) : day + 'T09:00';
  const end = event ? localTime(event.endsAt) : day + 'T10:00';
  const locked = event?.scheduleLocked;
  return (
    <>
      <label>
        {t.title}
        <input name="name" required pattern=".*\S.*" maxLength={160} defaultValue={event?.name} />
      </label>
      <label>
        {t.kind}
        <select name="kind" disabled={locked} defaultValue={event?.kind ?? 'CEREMONY'}>
          {kinds.map((kind) => (
            <option key={kind} value={kind}>
              {t[kind]}
            </option>
          ))}
        </select>
      </label>
      <div className="paired">
        <label>
          {t.start}
          <input
            type="datetime-local"
            disabled={locked}
            name="startsAt"
            required
            min="1000-01-01T00:00"
            max="9999-12-31T23:59"
            defaultValue={start}
          />
        </label>
        <label>
          {t.end}
          <input
            type="datetime-local"
            disabled={locked}
            name="endsAt"
            required
            min="1000-01-01T00:00"
            max="9999-12-31T23:59"
            defaultValue={end}
          />
        </label>
      </div>
      <p className="hint">{t.timeZone}</p>
      <label>
        {t.location}
        <input
          name="location"
          disabled={locked}
          maxLength={240}
          defaultValue={(event ? event.location : project.location) ?? ''}
        />
      </label>
      {locked && <p className="hint">{t.locked}</p>}
      <label>
        {t.description}
        <textarea name="description" maxLength={4000} defaultValue={event?.description ?? ''} />
      </label>
    </>
  );
}

function ceremonyFields(form: HTMLFormElement, event?: Ceremony) {
  const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
  if (!event?.scheduleLocked) {
    if (data.endsAt <= data.startsAt) throw new ApiError(400, 'INVALID_INTERVAL');
    // Unchanged instants retain any precision from older schedule records.
    if (event && data.startsAt === localTime(event.startsAt)) delete data.startsAt;
    else data.startsAt += '+07:00';
    if (event && data.endsAt === localTime(event.endsAt)) delete data.endsAt;
    else data.endsAt += '+07:00';
  }
  return data;
}

export function Editor({ action, project, locale, day, close, saved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>();
  const t = labels[locale];
  const heading =
    action.type === 'project'
      ? t.editProject
      : action.type === 'event'
        ? action.event
          ? t.editEvent
          : t.add
        : action.type === 'remove'
          ? t.removeEvent
          : t[action.type];
  const editing = action.type === 'project' || action.type === 'event';
  useEffect(() => {
    const current = dialog.current!;
    current.showModal();
    return () => current.close();
  }, []);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setFailure(undefined);
    const base = 'weddings/' + project.id;
    try {
      switch (action.type) {
        case 'project':
          await api(base, 'PATCH', projectFields(e.currentTarget), project.revision);
          break;
        case 'event': {
          const event = action.event;
          await api(
            base + '/events' + (event ? '/' + event.id : ''),
            event ? 'PATCH' : 'POST',
            ceremonyFields(e.currentTarget, event),
            project.revision,
          );
          break;
        }
        case 'remove':
          await api(base + '/events/' + action.event.id, 'DELETE', undefined, project.revision);
          break;
        default: {
          const status =
            action.type === 'complete' ? 'COMPLETED' : action.type === 'archive' ? 'ARCHIVED' : 'PLANNING';
          await api(base + '/status', 'PATCH', { status }, project.revision);
        }
      }
      saved(
        action.type === 'remove' ? t.removed : action.type === 'event' && !action.event ? t.added : t.updated,
      );
    } catch (error) {
      setFailure(error);
      setBusy(false);
    }
  }
  const reload =
    failure instanceof ApiError && (failure.message === 'STALE_PROJECT' || failure.status === 401);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="dialog-heading"
      className="planner-dialog"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form className="plan-form" onSubmit={save}>
        <h2 id="dialog-heading">{heading}</h2>
        {action.type === 'project' && <ProjectFields locale={locale} project={project} />}
        {action.type === 'event' && (
          <EventFields locale={locale} project={project} day={day} event={action.event} />
        )}
        {action.type === 'remove' && (
          <p>
            {t.confirmRemove} <strong>{action.event.name}</strong>
          </p>
        )}
        {action.type === 'archive' && <p>{t.archivePrompt}</p>}
        {action.type === 'complete' && <p>{t.completePrompt}</p>}
        {(action.type === 'restore' || action.type === 'reopen') && (
          <p>
            {project.name} → {t.PLANNING}
          </p>
        )}
        {!!failure && <p role="alert">{errorText(failure, locale)}</p>}
        <div className="plan-actions">
          <button type="button" className="plain" disabled={busy} onClick={close}>
            {t.cancel}
          </button>
          {reload ? (
            <button type="button" onClick={() => window.location.reload()}>
              {t.reload}
            </button>
          ) : (
            <button type="submit" disabled={busy} className={action.type === 'remove' ? 'danger' : ''}>
              {busy ? copy[locale].loading : editing ? t.save : heading}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
