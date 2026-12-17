import { BadRequestException } from '@nestjs/common';
import { EventKind, WeddingStatus } from '@prisma/client';

function invalid(code = 'INVALID_FIELDS'): never {
  throw new BadRequestException(code);
}

function fields(input: unknown, allowed: string[]) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) invalid();
  const keys = Object.keys(input);
  if (!keys.length || keys.some((key) => !allowed.includes(key))) invalid();
  return input as Record<string, unknown>;
}

function requiredText(value: unknown, limit: number) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > limit || value.includes('\0'))
    invalid();
  return value.trim();
}

function optionalText(value: unknown, limit: number) {
  if (value === undefined) return undefined;
  if (value === null || (typeof value === 'string' && !value.trim())) return null;
  return requiredText(value, limit);
}

export function calendarDate(value: unknown) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) invalid('INVALID_DATE');
  const date = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) invalid('INVALID_DATE');
  return date;
}

// Require an explicit offset so the API host's timezone never affects a schedule.
export function instant(value: unknown) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/.test(
      value,
    )
  )
    invalid('INVALID_DATE');
  calendarDate(value.slice(0, 10));
  const date = new Date(value);
  const localYear = new Date(date.getTime() + 7 * 3600000).getUTCFullYear();
  if (!Number.isFinite(date.getTime()) || localYear < 1000 || localYear > 9999) invalid('INVALID_DATE');
  return date;
}

export function projectInput(input: unknown, creating = false) {
  const body = fields(input, ['name', 'partnerOne', 'partnerTwo', 'weddingDate', 'location', 'notes']);
  return {
    name: creating || body.name !== undefined ? requiredText(body.name, 120) : undefined,
    partnerOne: optionalText(body.partnerOne, 120),
    partnerTwo: optionalText(body.partnerTwo, 120),
    weddingDate:
      body.weddingDate === undefined
        ? undefined
        : body.weddingDate === null
          ? null
          : calendarDate(body.weddingDate),
    location: optionalText(body.location, 240),
    notes: optionalText(body.notes, 4000),
  };
}

export function projectStatus(input: unknown) {
  const { status } = fields(input, ['status']);
  if (!Object.values(WeddingStatus).includes(status as WeddingStatus)) invalid();
  return status as WeddingStatus;
}

export function eventInput(input: unknown, creating = false) {
  const body = fields(input, ['name', 'kind', 'startsAt', 'endsAt', 'location', 'description']);
  if (body.kind !== undefined && !Object.values(EventKind).includes(body.kind as EventKind)) invalid();
  return {
    name: creating || body.name !== undefined ? requiredText(body.name, 160) : undefined,
    kind: body.kind as EventKind | undefined,
    starts_at: creating || body.startsAt !== undefined ? instant(body.startsAt) : undefined,
    ends_at: creating || body.endsAt !== undefined ? instant(body.endsAt) : undefined,
    location: optionalText(body.location, 240),
    description: optionalText(body.description, 4000),
  };
}
