import { useEffect, useState, type FormEvent } from 'react';
import { UsersRound, ArrowUpRight } from 'lucide-react';
import { api, ApiError, errorText, type Locale } from '../planning/model';
import { stamp } from '../booking/model';
import { coordination } from './labels';
import { Modal, type useSection } from './common';
import type { ChecklistData } from './checklist';

export function SharedPlans({ locale }: { locale: Locale }) {
  const t = coordination[locale];
  const [plans, setPlans] = useState<{ id: string; name: string }[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const link = (id: string) => '/' + locale + '/weddings/' + id + '/checklist';
  useEffect(() => {
    let active = true;
    api<typeof plans>('shared-plans')
      .then((rows) => {
        if (active) setPlans(rows);
      })
      .catch((e) => {
        if (active) setError(errorText(e, locale));
      });
    return () => {
      active = false;
    };
  }, [locale]);
  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const code = new FormData(event.currentTarget).get('code');
      const { id } = await api<{ id: string }>('shared-plans', 'POST', { code });
      window.location.assign(link(id));
    } catch (e) {
      setError(
        e instanceof ApiError && [400, 404].includes(e.status) ? t.shareInvalid : errorText(e, locale),
      );
      setBusy(false);
    }
  }
  return (
    <section className="shared-plans sheet">
      {!!plans.length && (
        <>
          <h2>{t.sharedWithMe}</h2>
          {plans.map((plan) => (
            <a key={plan.id} href={link(plan.id)}>
              {plan.name} <ArrowUpRight size={18} />
            </a>
          ))}
        </>
      )}
      <details>
        <summary>
          <UsersRound size={18} aria-hidden /> {t.joinPlan}
        </summary>
        <form onSubmit={join}>
          <label>
            {t.code}
            <input name="code" required maxLength={32} autoComplete="off" spellCheck={false} />
          </label>
          <button disabled={busy}>{t.join}</button>
        </form>
      </details>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

type Props = {
  locale: Locale;
  row: ChecklistData;
  busy: boolean;
  send: ReturnType<typeof useSection<ChecklistData>>['send'];
};

export function ShareChecklist({ row, locale, busy, send }: Props) {
  const t = coordination[locale];
  const [code, setCode] = useState('');
  const { share, access } = row;
  if (!access) return null;
  if (access !== 'OWNER')
    return (
      <p className="shared-note">
        {t.access} · {t[access]} · {t.ownerReminders}
      </p>
    );
  const active = row.status === 'PLANNING';
  if (!active && !share) return null;
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const canEdit = new FormData(event.currentTarget).get('permission') === 'EDIT';
    const result = await send('/share', share ? 'PATCH' : 'POST', { canEdit });
    if (result?.token) setCode(result.token);
  }
  return (
    <details className="shared-plans sheet">
      <summary>
        <UsersRound size={18} aria-hidden /> {t.sharePlan}
        {share?.joined && (
          <span>
            {' '}
            · {share.partnerName || t.PARTNER} · {share.canEdit ? t.EDIT : t.VIEW}
          </span>
        )}
      </summary>
      <p className="meta">
        {t.shareInfo} {t.ownerReminders}
      </p>
      {share?.expiresAt && (
        <p>
          {t.inviteUntil} · {stamp(share.expiresAt, locale)}
        </p>
      )}
      <form onSubmit={save}>
        {active && (
          <>
            <label>
              {t.access}
              <select
                name="permission"
                key={String(share?.canEdit)}
                defaultValue={share?.canEdit ? 'EDIT' : 'VIEW'}
              >
                <option value="VIEW">{t.VIEW}</option>
                <option value="EDIT">{t.EDIT}</option>
              </select>
            </label>
            <button disabled={busy}>{share ? t.save : t.invitePartner}</button>
          </>
        )}
        {share && (
          <button type="button" className="plain" disabled={busy} onClick={() => send('/share', 'DELETE')}>
            {share.joined ? t.revokeAccess : t.cancelInvite}
          </button>
        )}
      </form>
      {code && (
        <Modal title={t.code} close={() => setCode('')} busy={false}>
          <p>{t.shareCode}</p>
          <input
            autoFocus
            readOnly
            aria-label={t.code}
            value={code}
            onFocus={(e) => e.target.select()}
            onClick={(e) => e.currentTarget.select()}
          />
          <div className="plan-actions">
            <button onClick={() => setCode('')}>{t.close}</button>
          </div>
        </Modal>
      )}
    </details>
  );
}
