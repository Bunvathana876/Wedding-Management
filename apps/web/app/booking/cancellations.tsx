import { Clock3 } from 'lucide-react';
import type { Locale } from '../catalog-types';
import { bookingLabels } from './labels';
import { stamp, type Booking, type Submit } from './model';

export function Cancellations({
  row,
  admin,
  locale,
  busy,
  submit,
}: {
  row: Booking;
  admin: boolean;
  locale: Locale;
  busy: boolean;
  submit: Submit;
}) {
  const t = bookingLabels[locale];
  const pending = row.cancellations.find((c) => c.decision === null);
  const past = row.cancellations.filter((c) => c.decision !== null);
  const path = 'bookings/' + row.id + '/cancellations';
  const decision = 'admin/' + path + '/' + pending?.id + '/decision';
  return (
    <>
      {pending ? (
        <div className="cancel-review">
          <h3>
            <Clock3 size={18} /> {t.awaitingReview}
          </h3>
          {pending.requestedAt && <span className="meta">{stamp(pending.requestedAt, locale)}</span>}
          <p>{pending.reason}</p>
          <p className="meta">{t.hold}</p>
          {admin && (
            <>
              <button
                disabled={busy}
                onClick={() => {
                  if (confirm(t.approvePrompt)) void submit(decision, { decision: 'APPROVED' }, t.approved);
                }}
              >
                {t.approve}
              </button>
              <details>
                <summary>{t.decline}</summary>
                <form
                  className="plan-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submit(
                      decision,
                      { decision: 'REJECTED', note: new FormData(e.currentTarget).get('note') },
                      t.declined,
                    );
                  }}
                >
                  <label>
                    {t.rejectReason}
                    <textarea name="note" required maxLength={500} />
                  </label>
                  <button className="danger" disabled={busy}>
                    {t.decline}
                  </button>
                </form>
              </details>
            </>
          )}
        </div>
      ) : (
        row.status === 'CONFIRMED' &&
        !admin && (
          <details className="cancel-ask">
            <summary>{t.ask}</summary>
            <p className="meta">{t.hold}</p>
            <form
              className="plan-form"
              onSubmit={(e) => {
                e.preventDefault();
                void submit(
                  path,
                  { reason: new FormData(e.currentTarget).get('reason') },
                  t.sentCancellation,
                );
              }}
            >
              <label>
                {t.cancelReason}
                <textarea required name="reason" maxLength={500} />
              </label>
              <button disabled={busy}>{t.sendCancellation}</button>
            </form>
          </details>
        )
      )}
      {past.map((c) => (
        <div className="cancel-log" key={c.id}>
          <h3>{c.decision === 'APPROVED' ? t.approved : t.declined}</h3>
          {c.decidedAt && <span className="meta">{stamp(c.decidedAt, locale)}</span>}
          {c.note && <p>{c.note}</p>}
          <details>
            <summary>{t.original}</summary>
            {c.requestedAt && <span className="meta">{stamp(c.requestedAt, locale)}</span>}
            <p>{c.reason}</p>
          </details>
        </div>
      ))}
    </>
  );
}
