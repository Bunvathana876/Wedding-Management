import { EventKind, WeddingStatus } from '@prisma/client';

const security = [{ session: [] }];
const id = { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } };
const revision = {
  name: 'If-Match',
  in: 'header',
  required: false,
  schema: { type: 'string', example: '"2"' },
  description: 'Quoted revision from the project. A stale edit returns 409.',
};
const optionalText = (maxLength: number) => ({ type: 'string', maxLength, nullable: true });
const project = {
  name: { type: 'string', maxLength: 120 },
  partnerOne: optionalText(120),
  partnerTwo: optionalText(120),
  weddingDate: { type: 'string', format: 'date', nullable: true },
  location: optionalText(240),
  notes: optionalText(4000),
};
const event = {
  name: { type: 'string', maxLength: 160 },
  kind: { type: 'string', enum: Object.values(EventKind) },
  startsAt: { type: 'string', format: 'date-time', example: '2030-03-21T08:00:00+07:00' },
  endsAt: { type: 'string', format: 'date-time', example: '2030-03-21T09:00:00+07:00' },
  location: optionalText(240),
  description: optionalText(4000),
};
function operation(summary: string, status = 200, properties?: object, required?: string[], edit = false) {
  return {
    summary,
    security,
    tags: ['Wedding planning'],
    parameters: edit ? [revision] : [],
    requestBody: properties
      ? {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                additionalProperties: false,
                minProperties: 1,
                properties,
                required,
              },
            },
          },
        }
      : undefined,
    responses: {
      [status]: { description: 'Success' },
      400: { description: 'Check the fields, dates and time interval' },
      401: { description: 'Sign in required' },
      403: { description: 'Customer account and valid origin required' },
      404: { description: 'Project or event unavailable' },
      409: { description: 'Read-only project, stale revision or protected booking' },
    },
  };
}

export const planningPaths = {
  '/weddings': {
    get: operation('List my projects with event counts'),
    post: operation('Create a wedding', 201, project, ['name']),
  },
  '/weddings/{id}': {
    parameters: [id],
    get: operation('Read my wedding and chronological schedule'),
    patch: operation('Update wedding details', 200, project, undefined, true),
  },
  '/weddings/{id}/status': {
    parameters: [id],
    patch: operation(
      'Change project status',
      200,
      { status: { type: 'string', enum: Object.values(WeddingStatus) } },
      ['status'],
      true,
    ),
  },
  '/weddings/{id}/events': {
    parameters: [id],
    get: operation('Read the schedule'),
    post: operation('Add a ceremony or event', 201, event, ['name', 'startsAt', 'endsAt'], true),
  },
  '/weddings/{id}/events/{eventId}': {
    parameters: [id, { ...id, name: 'eventId' }],
    get: operation('Read an event'),
    patch: operation('Edit an event', 200, event, undefined, true),
    delete: operation('Remove an event without booking history', 204, undefined, undefined, true),
  },
};
