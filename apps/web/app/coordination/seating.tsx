import { useState } from 'react';
import { Armchair, Plus, X } from 'lucide-react';
import { numberLabel, type Locale } from '../planning/model';
import type { useSection } from './common';
import type { GuestList } from './guests';
import { coordination } from './labels';

type Props = {
  locale: Locale;
  row: GuestList;
  editable: boolean;
  busy: boolean;
  send: ReturnType<typeof useSection<GuestList>>['send'];
};

export function Seating({ locale, row, editable, busy, send }: Props) {
  const [floor, setFloor] = useState(false);
  const en = locale === 'en';
  const t = coordination[locale];
  const attending = row.guests.filter((g) => g.response === 'ATTENDING');
  const waiting = attending.filter((g) => !g.tableId);
  const n = (count: number) => numberLabel(count, locale);
  const names = new Map(row.tables.map((table) => [table.id, table.name]));
  const move = (guestId: string, tableId: string | null) =>
    send('/' + guestId + '/seat', 'PATCH', { tableId });
  return (
    <details id="seating" className="sheet seating" open={typeof window !== 'undefined' && window.location.hash === '#seating'}>
      <summary>
        <Armchair size={20} aria-hidden />
        {t.seating}
        <span>
          {n(attending.length - waiting.length)} / {n(attending.length)} {t.seated}
        </span>
      </summary>
      {editable && (
        <>
          <p className="meta">{t.tableHelp}</p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const data = new FormData(form);
              if (
                await send('/tables', 'POST', {
                  name: data.get('name'),
                  capacity: Number(data.get('capacity')),
                })
              )
                form.reset();
            }}
          >
            <label>
              {t.table}
              <input name="name" required maxLength={60} />
            </label>
            <label>
              {t.capacity}
              <input name="capacity" type="number" required min={1} max={50} defaultValue={10} />
            </label>
            <button disabled={busy}>
              <Plus size={17} />
              {t.addTable}
            </button>
          </form>
        </>
      )}
      {!!waiting.length && (
        <p className="seat-waiting">
          <strong>
            {t.unseated} · {n(waiting.length)}
          </strong>{' '}
          {waiting.map((g) => g.name).join(', ')}
        </p>
      )}
      <div className="floor-switch">
        <button className="plain" aria-pressed={!floor} onClick={() => setFloor(false)}>{en ? 'List' : 'បញ្ជី'}</button>
        <button className="plain" aria-pressed={floor} onClick={() => setFloor(true)}>{en ? 'Floor plan' : 'ប្លង់ទីតាំង'}</button>
      </div>
      {floor ? (
        <div className="floor">
          <strong>{en ? 'Stage' : 'ឆាក'}</strong>
          <div className="hall">
            {row.tables.map((table) => {
              const count = attending.filter((g) => g.tableId === table.id).length;
              const full = count >= table.capacity;
              return (
                <div key={table.id} className="floor-table" data-full={full}>
                  <strong>{table.name}</strong>
                  {n(count)} / {n(table.capacity)}
                  {full && <span>{t.full}</span>}
                </div>
              );
            })}
          </div>
          <strong>{en ? 'Entrance' : 'ច្រកចូល'}</strong>
        </div>
      ) : (
      <div className="seat-grid">
        {row.tables.map((table) => {
          const guests = attending.filter((g) => g.tableId === table.id);
          const full = guests.length >= table.capacity;
          return (
            <section key={table.id}>
              <h3>{table.name}</h3>
              <div className="seat-ring">
                {Array.from({ length: table.capacity }, (_, i) => (
                  <i
                    key={i}
                    aria-hidden
                    data-filled={i < guests.length}
                    style={{ transform: 'rotate(' + (360 * i) / table.capacity + 'deg) translateY(-3.7rem)' }}
                  />
                ))}
                {n(guests.length)} / {n(table.capacity)}
              </div>
              {guests.map((g) => (
                <div key={g.id} className="seat-person">
                  {g.name}
                  {editable && (
                    <button
                      className="plain"
                      disabled={busy}
                      aria-label={t.release + ' · ' + g.name}
                      onClick={() => move(g.id, null)}
                    >
                      <X size={17} />
                    </button>
                  )}
                </div>
              ))}
              {editable && !full && (
                <select
                  aria-label={t.assign + ' · ' + table.name}
                  disabled={busy || guests.length === attending.length}
                  value=""
                  onChange={(e) => move(e.target.value, table.id)}
                >
                  <option disabled value="">
                    {t.assign}
                  </option>
                  {attending
                    .filter((g) => g.tableId !== table.id)
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                        {g.tableId ? ' · ' + names.get(g.tableId) : ''}
                      </option>
                    ))}
                </select>
              )}
              {full && <strong>{t.full}</strong>}
              {editable && !guests.length && (
                <button
                  className="plain"
                  disabled={busy}
                  onClick={() => send('/tables/' + table.id, 'DELETE')}
                >
                  {t.remove}
                </button>
              )}
            </section>
          );
        })}
      </div>
      )}
    </details>
  );
}
