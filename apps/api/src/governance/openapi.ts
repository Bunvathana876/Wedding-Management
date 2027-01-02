const text = { type: 'string' };
const id = { type: 'string', format: 'uuid' };
const email = { type: 'string', format: 'email', maxLength: 254 };
const password = { type: 'string', format: 'password', minLength: 12, maxLength: 128, writeOnly: true };
const locale = { type: 'string', enum: ['km', 'en'] };
const dates = { from: { type: 'string', format: 'date' }, to: { type: 'string', format: 'date' } };
const page = { type: 'integer', minimum: 1, maximum: 999999 };
const query = (schema: Record<string, object>) =>
  Object.entries(schema).map(([name, schema]) => ({ name, schema, in: 'query' }));
function operation(
  summary: string,
  opts: {
    status?: number;
    body?: Record<string, object>;
    required?: string[];
    public?: boolean;
    query?: Record<string, object>;
  } = {},
) {
  return {
    tags: ['Accounts and reporting'],
    summary,
    security: opts.public ? [] : [{ session: [] }],
    parameters: opts.query ? query(opts.query) : undefined,
    requestBody: opts.body
      ? {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                minProperties: 1,
                additionalProperties: false,
                properties: opts.body,
                required: opts.required?.length === 0 ? undefined : (opts.required ?? Object.keys(opts.body)),
              },
            },
          },
        }
      : undefined,
    responses: {
      [opts.status ?? 200]: { description: 'Success' },
      400: { description: 'Invalid input, expired or used token' },
      401: { description: 'Authentication required' },
      403: { description: 'Access denied or wrong Origin' },
      404: { description: 'No matching customer' },
      409: { description: 'Conflict' },
      429: { description: 'Retry later' },
      503: { description: 'Recovery relay unavailable' },
    },
  };
}
export const governancePaths = {
  '/auth/register': {
    post: operation('Create a customer account', { public: true, status: 201, body: { email, password } }),
  },
  '/auth/login': { post: operation('Start a session', { public: true, body: { email, password } }) },
  '/auth/logout': { post: operation('End this session', { status: 204 }) },
  '/auth/me': {
    get: operation('Read my profile'),
    patch: operation('Edit my display name and preferred locale', {
      body: { displayName: { type: 'string', nullable: true, maxLength: 100 }, preferredLocale: locale },
      required: [],
    }),
  },
  '/auth/forgot-password': {
    post: operation('Request a reset link. Acknowledgement does not reveal membership.', {
      status: 202,
      public: true,
      body: { email, locale },
      required: ['email'],
    }),
  },
  '/auth/reset-password': {
    post: operation('Use a reset token once and revoke all sessions', {
      public: true,
      status: 204,
      body: { token: { type: 'string', writeOnly: true, pattern: '^[0-9a-f]{64}$' }, password },
    }),
  },
  '/reports/overview': {
    get: operation('Admin or manager. Daily requests and top packages by ever-confirmed bookings. Request dates in Phnom Penh, inclusive, 366 days maximum.', {
      query: dates,
    }),
  },
  '/reports/weddings/count': { get: operation('Admin or manager. Count all wedding projects') },
  '/admin/accounts/count': { get: operation('Admin. Count all accounts') },
  '/admin/customers': {
    get: operation('Admin. Search customer accounts, 20 per page', {
      query: { q: text, page, status: { type: 'string', enum: ['active', 'suspended'] } },
    }),
  },
  '/admin/customers/{id}': {
    parameters: [{ in: 'path', name: 'id', required: true, schema: id }],
    patch: operation('Admin. Suspend or reactivate a customer', { body: { active: { type: 'boolean' } } }),
  },
  '/admin/audit': {
    get: operation('Admin. Filter by date, exact action, actor or record ID', {
      query: { ...dates, page, id, action: text },
    }),
  },
};
