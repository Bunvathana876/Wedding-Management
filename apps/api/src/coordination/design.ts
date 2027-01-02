import { cleanPhoto, fields, ids, invalid, str } from '../catalog/input';
import type { Tx } from './project';

export function design(row: {
  theme: string;
  greeting_en: string | null;
  greeting_km: string | null;
  cover_webp: Uint8Array | null;
} | null) {
  return {
    theme: row?.theme ?? 'classic',
    en: row?.greeting_en ?? '',
    km: row?.greeting_km ?? '',
    cover: row?.cover_webp ? Buffer.from(row.cover_webp).toString('base64') : null,
  };
}

export async function saveDesign(tx: Tx, wedding_id: string, input: unknown) {
  const body = fields(input, ['theme', 'en', 'km', 'cover', 'events']);
  if (body.theme !== 'classic' && body.theme !== 'floral') invalid('Invalid theme');
  const selected = ids(body.events);
  let cover_webp;
  if (body.cover === null) cover_webp = null;
  else if (body.cover !== undefined) {
    const buffer = Buffer.from(str(body.cover, 87384), 'base64');
    if (buffer.length > 65536 || buffer.toString('base64') !== body.cover) invalid('Invalid cover');
    cover_webp = await cleanPhoto({ buffer, mimetype: 'image/webp' });
    if (cover_webp.length > 65536) invalid('Invalid cover');
  }
  const data = {
    theme: body.theme,
    greeting_en: body.en === '' ? null : str(body.en, 320),
    greeting_km: body.km === '' ? null : str(body.km, 320),
    cover_webp,
  };
  await tx.events.updateMany({ where: { wedding_id, show_on_invitation: true }, data: { show_on_invitation: false } });
  const updated = await tx.events.updateMany({
    where: { wedding_id, id: { in: selected } }, data: { show_on_invitation: true },
  });
  if (updated.count !== selected.length) invalid('Invalid event');
  await tx.invitation_settings.upsert({ where: { wedding_id }, create: { wedding_id, ...data }, update: data });
}
