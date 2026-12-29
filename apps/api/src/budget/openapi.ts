const uuid = { type: 'string', format: 'uuid' };
const amount = { type: 'string', example: '150.25', pattern: '^[0-9]{1,10}([.][0-9]{1,2})?$' };
const allocation = { category: { type: 'string', maxLength: 100 }, amountUsd: amount };
const expense = {
  allocationId: uuid,
  amountUsd: amount,
  spentOn: { type: 'string', format: 'date' },
  note: { type: 'string', maxLength: 500 },
  deposit: { type: 'boolean' },
  bookingId: { ...uuid, nullable: true },
};
const base = '/weddings/{id}/budget';
const params = (...names: string[]) =>
  ['id', ...names].map((name) => ({ name, in: 'path', required: true, schema: uuid }));
function operation(summary: string, properties?: object, status = 200, edit = true) {
  return {
    summary,
    tags: ['Wedding budget'],
    security: [{ session: [] }],
    parameters: edit ? [{ name: 'If-Match', in: 'header', schema: { type: 'string', example: '"2"' } }] : [],
    requestBody: properties
      ? {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties,
                additionalProperties: false,
                required: Object.keys(properties).filter((k) => k !== 'bookingId' && k !== 'deposit'),
              },
            },
          },
        }
      : undefined,
    responses: {
      [status]: {
        description:
          'Current wedding budget, category and expense breakdown, separate booked values and project revision',
      },
      400: { description: 'Invalid date, description or USD amount' },
      401: { description: 'Sign in required' },
      403: { description: 'Customer account and valid origin required' },
      404: { description: 'Project or linked record unavailable' },
      409: { description: 'Stale or read-only project, duplicate or nonempty category, or missing budget' },
    },
  };
}
export const budgetPaths = {
  [base]: {
    parameters: params(),
    get: operation('View my wedding budget', undefined, 200, false),
    patch: operation('Set the total budget', { totalUsd: amount }),
  },
  [base + '/allocations']: {
    parameters: params(),
    post: operation('Allocate a category amount', allocation, 201),
  },
  [base + '/allocations/{allocationId}']: {
    parameters: params('allocationId'),
    patch: operation('Edit category and amount', allocation),
    delete: operation('Remove an empty category'),
  },
  [base + '/expenses']: {
    parameters: params(),
    post: operation('Record a personal expense with an optional booking', expense, 201),
  },
  [base + '/expenses/{expenseId}']: {
    parameters: params('expenseId'),
    patch: operation('Edit an expense. Use null to unlink a booking.', expense),
    delete: operation('Remove an expense'),
  },
};
