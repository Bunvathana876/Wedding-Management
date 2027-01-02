const id = { type: 'string', format: 'uuid' };
const params = (...names: string[]) =>
  ['id', ...names].map((name) => ({ name, in: 'path', required: true, schema: id }));
const guest = {
  name: { type: 'string', maxLength: 160 },
  email: { type: 'string', format: 'email', nullable: true },
};
const response = { type: 'string', enum: ['ATTENDING', 'DECLINED'] };
const token = { type: 'string', pattern: '^[0-9a-f]{64}$' };
const task = {
  title: { type: 'string', maxLength: 180 },
  priority: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH'] },
  dueOn: { type: 'string', format: 'date', nullable: true },
  remindDays: { type: 'integer', enum: [0, 1, 3, 7, 14, null], nullable: true },
  assignedTo: { type: 'string', enum: ['OWNER', 'PARTNER', null], nullable: true },
  completed: { type: 'boolean' },
};
function op(summary: string, properties?: object, required?: string[], status = 200, guestLink = false) {
  return {
    summary,
    tags: ['Guests, RSVP and checklist'],
    security: guestLink ? [] : [{ session: [] }],
    requestBody: properties
      ? {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties,
                required: required ?? Object.keys(properties),
                minProperties: 1,
                additionalProperties: false,
              },
            },
          },
        }
      : undefined,
    responses: {
      [status]: { description: 'Success' },
      400: { description: 'Invalid input or expired deadline' },
      403: { description: 'Wrong role or origin' },
      404: { description: 'Unavailable record or invalid invitation' },
      409: { description: 'Stale or read-only project, or missing link' },
    },
  };
}
const guests = '/weddings/{id}/guests',
  tasks = '/weddings/{id}/tasks';
export const coordinationPaths = {
  [guests]: {
    parameters: params(),
    get: op('View guests and attendance counts'),
    post: op('Add one person', guest, ['name'], 201),
  },
  [guests + '/arrivals']: {
    parameters: params(),
    post: op('Owner check-in with either a guest ID or a pass', {
      guestId: id, pass: { type: 'string', pattern: '^[0-9a-f]{48}$' },
    }),
  },
  [guests + '/{guestId}/correction']: {
    parameters: params('guestId'),
    post: op('Undo a mistaken arrival with an audit reason', { reason: { type: 'string', maxLength: 240 } }, ['reason']),
  },
  [guests + '/design']: {
    parameters: params(),
    patch: op('Edit invitation design and select visible ceremonies', {
      theme: { type: 'string', enum: ['classic', 'floral'] },
      en: { type: 'string', maxLength: 320 }, km: { type: 'string', maxLength: 320 },
      events: { type: 'array', items: id, maxItems: 100, uniqueItems: true },
      cover: { type: 'string', format: 'byte', nullable: true, description: 'WebP up to 64 KiB' },
    }, ['theme', 'en', 'km', 'events']),
  },
  [guests + '/tables']: {
    parameters: params(),
    post: op(
      'Add a seating table',
      { name: { type: 'string', maxLength: 60 }, capacity: { type: 'integer', minimum: 1, maximum: 50 } },
      undefined,
      201,
    ),
  },
  [guests + '/tables/{tableId}']: { parameters: params('tableId'),
    patch: op('Position a table in the hall', {
      x_pct: { type: 'number', minimum: 0, maximum: 100 },
      y_pct: { type: 'number', minimum: 0, maximum: 100 },
    }, ['x_pct', 'y_pct']),
    delete: op('Remove an empty table') },
  [guests + '/{guestId}/seat']: {
    parameters: params('guestId'),
    patch: op('Assign an attending guest or clear their seat', { tableId: { ...id, nullable: true } }),
  },
  [guests + '/{guestId}']: {
    parameters: params('guestId'),
    patch: op('Edit a guest', guest, []),
    delete: op('Remove a guest and their link'),
  },
  [guests + '/{guestId}/invitation']: {
    parameters: params('guestId'),
    post: op(
      'Issue or rotate a link. The secret is returned only once.',
      { expiresAt: { type: 'string', format: 'date-time' } },
      undefined,
      201,
    ),
    delete: op('Revoke link and retain response'),
  },
  [guests + '/{guestId}/response']: {
    parameters: params('guestId'),
    patch: op('Correct RSVP or use null to reset', {
      response: { ...response, nullable: true, enum: [...response.enum, null] },
    }),
  },
  '/rsvp/preview': { post: op('Read one invitation without signing in', { token }, undefined, 200, true) },
  '/rsvp/pass': { post: op('Issue a replacement entry pass for an attending guest', { token }, ['token'], 200, true) },
  '/rsvp/respond': {
    post: op('Submit or change an RSVP before the deadline', { token, response }, undefined, 200, true),
  },
  [tasks]: {
    parameters: params(),
    get: op('Task progress and chronological ceremonies'),
    post: op('Add a task', task, ['title'], 201),
  },
  '/shared-plans': {
    get: op('List checklists shared with me'),
    post: op(
      'Accept a private invitation code',
      { code: { type: 'string', pattern: '^[a-f0-9]{32}$' } },
      undefined,
      201,
    ),
  },
  [tasks + '/template']: { parameters: params(), post: op('Add missing wedding-day tasks', {}, [], 201) },
  [tasks + '/share']: {
    parameters: params(),
    post: op(
      'Invite a partner for seven days. Code returned once.',
      { canEdit: { type: 'boolean' } },
      undefined,
      201,
    ),
    patch: op('Change partner access', { canEdit: { type: 'boolean' } }),
    delete: op('Revoke access and clear partner task assignments'),
  },
  [tasks + '/{taskId}']: {
    parameters: params('taskId'),
    patch: op('Update, complete or reopen a task', task, []),
    delete: op('Remove task and reminder'),
  },
  '/notifications': { get: op('Refresh due reminders and list my in-app notices') },
  '/notifications/{id}/read': {
    parameters: params(),
    post: op('Mark one notice read', undefined, undefined, 204),
  },
  '/notifications/read': { post: op('Mark all my notices read', undefined, undefined, 204) },
};
