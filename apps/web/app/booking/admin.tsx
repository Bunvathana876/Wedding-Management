import { SearchCheck, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { api, type Locale } from '../planning/model';
import { labels } from '../planning/labels';
import { type Blocks, type Booking, type Resource, type Submit, interval, message, nameOf } from './model';
import { bookingLabels } from './labels';
import { TimeFields, times } from './request';

type Props = { locale: Locale; busy: boolean; submit: Submit };
type Choice = { id: string; name: string; available: boolean };

export function Review({ row, locale, busy, submit }: { row: Booking } & Props) {
  const t = bookingLabels[locale];
  const [choices, setChoices] = useState<Choice[]>();
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const path = 'admin/bookings/' + row.id + '/';
  async function check() {
    setChecking(true);
    setError('');
    setChoices(undefined);
    try {
      setChoices(await api<Choice[]>(path + 'availability'));
    } catch (e) {
      setError(message(e, locale));
    } finally {
      setChecking(false);
    }
  }
  if (row.status === 'CONFIRMED' && Date.parse(row.endsAt) <= Date.now())
    return (
      <button
        disabled={busy}
        onClick={() => {
          if (confirm(t.completePrompt)) void submit(path + 'complete', {}, t.done);
        }}
      >
        {t.complete}
      </button>
    );
  if (row.status !== 'REQUESTED' && row.status !== 'VERIFYING') return null;
  const first = choices?.find((r) => r.available);
  return (
    <div className="review-panel">
      {row.status === 'REQUESTED' ? (
        <button disabled={busy} onClick={() => submit(path + 'verify', {}, t.checking)}>
          <ShieldCheck size={17} /> {t.verify}
        </button>
      ) : (
        <>
          <button disabled={busy || checking} onClick={check}>
            <SearchCheck size={17} /> {choices ? t.recheck : t.check}
          </button>
          {error && <p role="alert">{error}</p>}
          {choices && (
            <form
              className="plan-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                const saved = await submit(
                  path + 'offer',
                  {
                    resourceId: data.get('resourceId'),
                    priceUsd: data.get('priceUsd'),
                    shopVerified: data.has('shopVerified'),
                  },
                  t.offerSent,
                );
                if (!saved) void check();
              }}
            >
              <label>
                {t.team}
                <select name="resourceId" required defaultValue={first?.id || ''}>
                  {!first && <option value="">{t.noneFree}</option>}
                  {choices.map((r) => (
                    <option key={r.id} value={r.id} disabled={!r.available}>
                      {r.name} · {r.available ? t.available : t.busy}
                    </option>
                  ))}
                </select>
              </label>
              {!first ? (
                <p>{t.noneFree}</p>
              ) : (
                <>
                  <label>
                    {t.price}
                    <input
                      type="number"
                      inputMode="decimal"
                      name="priceUsd"
                      min="0"
                      max="9999999999.99"
                      step="0.01"
                      required
                      defaultValue={row.advertisedUsd}
                    />
                  </label>
                  <label className="shop-check">
                    <input type="checkbox" name="shopVerified" required />
                    {t.verified}
                  </label>
                  <button disabled={busy}>{t.offer}</button>
                </>
              )}
            </form>
          )}
        </>
      )}
      <details>
        <summary>{t.reject}</summary>
        <form
          className="plan-form"
          onSubmit={(e) => {
            e.preventDefault();
            void submit(path + 'reject', { reason: new FormData(e.currentTarget).get('reason') }, t.rejected);
          }}
        >
          <label>
            {t.rejectReason}
            <textarea name="reason" maxLength={500} required />
          </label>
          <button disabled={busy} className="danger">
            {t.reject}
          </button>
        </form>
      </details>
    </div>
  );
}

export function BlockEditor({ locale, blocks, busy, submit }: Props & { blocks: Blocks }) {
  const t = bookingLabels[locale];
  const label = (r: Resource) =>
    [nameOf(r.shops.shop_translations, locale), r.name].filter(Boolean).join(' · ');
  return (
    <div className="request-layout">
      <form
        className="sheet plan-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const data = new FormData(form);
          if (
            await submit(
              'admin/bookings/blocks',
              { resourceId: data.get('resourceId'), reason: data.get('reason'), ...times(data) },
              t.blocked,
            )
          )
            form.reset();
        }}
      >
        <h2>{t.block}</h2>
        <p>{t.blockHint}</p>
        <label>
          {t.team}
          <select name="resourceId" required defaultValue="">
            <option value="" disabled>
              —
            </option>
            {blocks.resources.map((r) => (
              <option key={r.id} value={r.id}>
                {label(r)}
              </option>
            ))}
          </select>
        </label>
        <p className="meta">{labels[locale].timeZone}</p>
        <TimeFields locale={locale} />
        <label>
          {t.blockReason}
          <input name="reason" required maxLength={500} />
        </label>
        <button disabled={busy}>{t.block}</button>
      </form>
      <section>
        {!blocks.blocks.length && <p>{t.noBlocks}</p>}
        {blocks.blocks.map((b) => (
          <article className="sheet" key={b.id}>
            <h3>{label(b.resources)}</h3>
            <p>{interval(b.starts_at, b.ends_at, locale)}</p>
            <p>{b.block_reason}</p>
            <button
              disabled={busy}
              onClick={() => {
                if (confirm(t.removeBlock))
                  void submit('admin/bookings/blocks/' + b.id, {}, t.released, 'DELETE');
              }}
            >
              {t.unblock}
            </button>
          </article>
        ))}
      </section>
    </div>
  );
}
