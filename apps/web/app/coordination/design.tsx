import { useState } from 'react';
import { Flower2, Heart } from 'lucide-react';
import { interval } from '../booking/model';
import { dateLabel, type Locale } from '../planning/model';
import { coordination } from './labels';
import type { GuestList } from './guests';
import type { useSection } from './common';

export type Design = { theme: string; en: string; km: string; cover: string | null };
export type ProgramItem = { name: string; starts_at: string; ends_at: string; location: string | null };

export function Cover({ design }: { design: Design }) {
  const Mark = design.theme === 'floral' ? Flower2 : Heart;
  return design.cover ? <img className="invitation-cover" src={'data:image/webp;base64,' + design.cover} alt="" />
    : <Mark className="rsvp-mark" aria-hidden size={44} />;
}

async function photo(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5242880) throw Error();
  const image = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 640 / Math.max(image.width, image.height));
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  for (const quality of [0.8, 0.55, 0.35]) {
    const url = canvas.toDataURL('image/webp', quality);
    if (url.startsWith('data:image/webp;') && url.length < 87000) return url.split(',')[1];
  }
  throw Error();
}

export function DesignEditor({ row, locale, busy, send, close }: {
  row: GuestList; locale: Locale; busy: boolean;
  send: ReturnType<typeof useSection<GuestList>>['send']; close: () => void;
}) {
  const en = locale === 'en', t = coordination[locale];
  const [draft, setDraft] = useState(row.invitationDesign);
  const [selected, setSelected] = useState(row.events.filter((event) => event.show_on_invitation).map((event) => event.id));
  const [reading, setReading] = useState(false);
  const [error, setError] = useState(false);
  return (
    <form className="sheet design-editor" onSubmit={async (e) => {
      e.preventDefault();
      const cover = draft.cover === row.invitationDesign.cover ? undefined : draft.cover;
      if (await send('/design', 'PATCH', { ...draft, cover, events: selected })) close();
    }}>
      <fieldset disabled={busy || reading}>
        <legend>{en ? 'Invitation design' : 'រចនាធៀបការ'}</legend>
        <label>{en ? 'Style' : 'រចនាប័ទ្ម'}
          <select value={draft.theme} onChange={(e) => setDraft({ ...draft, theme: e.target.value })}>
            <option value="classic">{en ? 'Classic' : 'បុរាណ'}</option>
            <option value="floral">{en ? 'Floral' : 'ផ្កា'}</option>
          </select>
        </label>
        {(['km', 'en'] as const).map((lang) => (
          <label key={lang}>{lang === 'en' ? 'English greeting' : 'សារអញ្ជើញជាភាសាខ្មែរ'}
            <textarea lang={lang} maxLength={320} value={draft[lang]}
              onChange={(e) => setDraft({ ...draft, [lang]: e.target.value })} />
          </label>
        ))}
        <label>{en ? 'Cover photo' : 'រូបគម្រប'} · JPEG, PNG, WebP ≤ 5 MB
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            e.target.value = '';
            setReading(true);
            setError(false);
            try { setDraft({ ...draft, cover: await photo(file) }); }
            catch { setError(true); }
            finally { setReading(false); }
          }} />
        </label>
        {error && <p role="alert">{en ? 'Try a smaller photo.' : 'សូមជ្រើសរូបតូចជាងនេះ។'}</p>}
        {draft.cover && <button type="button" className="plain" onClick={() => setDraft({ ...draft, cover: null })}>
          {en ? 'Remove cover' : 'លុបរូបគម្រប'}
        </button>}
        <p>{en ? 'Show these ceremonies to invited guests' : 'បង្ហាញពិធីទាំងនេះដល់ភ្ញៀវ'}</p>
        {row.events.map((event) => (
          <label key={event.id}>
            <input type="checkbox" checked={selected.includes(event.id)}
              onChange={(e) => setSelected(e.target.checked ? [...selected, event.id] : selected.filter((id) => id !== event.id))} />
            {event.name} · {interval(event.starts_at, event.ends_at, locale)}
          </label>
        ))}
        <button>{t.save}</button>
        <button className="plain" type="button" onClick={close}>{t.cancel}</button>
      </fieldset>
      <aside className={'invitation-preview ' + draft.theme}>
        <Cover design={draft} />
        <h3>{[row.partnerOne, row.partnerTwo].filter(Boolean).join(' & ')}</h3>
        {row.weddingDate && dateLabel(row.weddingDate, locale)}
        <p>{draft[locale] || t.invited}</p>
        {row.events.filter((event) => selected.includes(event.id)).map((event) => (
          <p key={event.id}>{event.name} · {interval(event.starts_at, event.ends_at, locale)} {event.location}</p>
        ))}
      </aside>
    </form>
  );
}
