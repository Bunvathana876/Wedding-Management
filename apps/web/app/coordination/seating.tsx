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
  const highlight = attending.find((g) => g.id === row.entry?.guestId)?.tableId;
  const waiting = attending.filter((g) => !g.tableId);
  const n = (count: number) => numberLabel(count, locale);
  const columns = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(row.tables.length))));
  const rows = Math.max(2, Math.ceil(row.tables.length / columns));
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
          {editable && (
            <div className="floor-guests">
              {attending.map((g) => (
                <span key={g.id} draggable={!busy} onDragStart={(e) => e.dataTransfer.setData('guest', g.id)}>
                  {g.name} · {names.get(g.tableId ?? '') ?? t.unseated}
                </span>
              ))}
            </div>
          )}
          <div className="hall-scroll">
          <div className="hall" style={{ width: columns * 9 + 'rem', height: rows * 9 + 'rem' }}>
            {row.tables.map((table, i) => {
              const x = table.x_pct ?? (i % columns) * 100 / (columns - 1);
              const y = table.y_pct ?? Math.floor(i / columns) * 100 / (rows - 1);
              function place(left: number, top: number) {
                if (!editable || busy) return;
                const bound = (v: number) => Math.min(100, Math.max(0, Math.round(v)));
                void send('/tables/' + table.id, 'PATCH', { x_pct: bound(left), y_pct: bound(top) });
              }
              const count = attending.filter((g) => g.tableId === table.id).length;
              const full = count >= table.capacity;
              return (
                <div key={table.id} className="floor-table" aria-current={table.id === highlight ? "true" : undefined} data-full={full} title={table.name}
                  style={{ left: x + '%', top: y + '%', transform: 'translate(-' + x + '%, -' + y + '%)' }}
                  tabIndex={editable ? 0 : undefined}
                  onKeyDown={(e) => {
                    if (!editable || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
                    e.preventDefault();
                    place(x + (e.key === 'ArrowLeft' ? -5 : e.key === 'ArrowRight' ? 5 : 0),
                      y + (e.key === 'ArrowUp' ? -5 : e.key === 'ArrowDown' ? 5 : 0));
                  }}
                  onPointerDown={(e) => {
                    if (!editable || busy || e.button !== 0) return;
                    const node = e.currentTarget, hall = node.parentElement!;
                    const startX = e.clientX, startY = e.clientY;
                    node.setPointerCapture(e.pointerId);
                    node.onpointermove = (event) => {
                      node.style.translate = (event.clientX - startX) + 'px ' + (event.clientY - startY) + 'px';
                    };
                    node.onlostpointercapture = () => { node.style.translate = ''; node.onpointermove = null; };
                    node.onpointerup = (event) => {
                      const dx = event.clientX - startX, dy = event.clientY - startY;
                      if (Math.abs(dx) + Math.abs(dy) > 3) {
                        place(x + dx * 100 / (hall.clientWidth - node.offsetWidth),
                          y + dy * 100 / (hall.clientHeight - node.offsetHeight));
                      }
                    };
                  }}
                  onDragOver={(e) => { if (editable && !busy && !full) e.preventDefault(); }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const guest = e.dataTransfer.getData('guest');
                    if (editable && !busy && !full && attending.some((g) => g.id === guest)) void move(guest, table.id);
                  }}>
                  <strong>{table.name}</strong>
                  {n(count)} / {n(table.capacity)}
                  {full && <span>{t.full}</span>}
                </div>
              );
            })}
          </div>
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
