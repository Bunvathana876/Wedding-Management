import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';

export function invalid(message: string): never {
  throw new BadRequestException(message);
}
export type Fields = Record<string, unknown>;
export function fields(input: unknown, allowed: string[]): Fields {
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).some((key) => !allowed.includes(key))
  )
    invalid('Unexpected fields');
  return input as Fields;
}
export function str(value: unknown, max = 160) {
  if (typeof value !== 'string' || value.includes('\0') || !value.trim() || value.trim().length > max)
    invalid('Invalid text');
  return value.trim();
}
export function uuid(value: unknown) {
  const id = str(value, 36);
  if (!/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) invalid('Invalid ID');
  return id.toLowerCase();
}
export function ids(value: unknown) {
  if (!Array.isArray(value) || value.length > 100) invalid('Invalid selection');
  const list = value.map(uuid);
  if (new Set(list).size !== list.length) invalid('Duplicate selection');
  return list;
}
export function bool(value: unknown) {
  if (typeof value !== 'boolean') invalid('Expected a boolean');
  return value;
}
export function price(value: unknown) {
  if (!['string', 'number'].includes(typeof value) || !/^\d{1,10}(\.\d{1,2})?$/.test(String(value)))
    invalid('Invalid USD amount');
  return String(value);
}
export function mediaUrl(kind: string, value: unknown) {
  const raw = str(value, 2048);
  if (!URL.canParse(raw)) invalid('Unsupported media URL');
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.port || url.username || url.password) invalid('Unsupported media URL');
  if (
    kind === 'PHOTO' &&
    url.hostname === 'images.unsplash.com' &&
    /^\/photo-[a-zA-Z0-9-]+$/.test(url.pathname)
  )
    return url.origin + url.pathname;
  if (kind === 'VIDEO') {
    const watch =
      ['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname) && url.pathname === '/watch';
    const id = watch ? url.searchParams.get('v') : url.hostname === 'youtu.be' ? url.pathname.slice(1) : null;
    if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) return 'https://www.youtube.com/watch?v=' + id;
  }
  invalid('Unsupported media URL');
}
export type PhotoFile = { buffer: Buffer; mimetype: string };
export async function cleanPhoto(file: PhotoFile) {
  try {
    const source = sharp(file.buffer, { limitInputPixels: 16000000, failOn: 'warning' });
    const meta = await source.metadata();
    if (
      !['jpeg', 'png', 'webp'].includes(meta.format ?? '') ||
      file.mimetype !== 'image/' + meta.format ||
      (meta.pages ?? 1) > 1
    )
      invalid('Unsupported photo');
    const data = await source
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer();
    if (data.length > 2097152) invalid('Photo too large');
    return new Uint8Array(data);
  } catch {
    return invalid('Invalid photo');
  }
}
