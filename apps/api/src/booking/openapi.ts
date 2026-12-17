const uuid = { type: 'string', format: 'uuid' };
const date = { type: 'string', format: 'date-time' };
const interval = { startsAt: date, endsAt: date };
const reason = { type: 'string', minLength: 1, maxLength: 500 };
function operation(summary: string, status = 200, properties?: object, required?: string[]) {
  return {
    summary,
    security: [{ session: [] }],
    tags: ['Service bookings'],
    requestBody: properties
      ? {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties,
                required: required ?? Object.keys(properties),
                additionalProperties: false,
              },
            },
          },
        }
      : undefined,
    responses: {
      [status]: { description: 'Success' },
      400: { description: 'Invalid inputs or service interval' },
      401: { description: 'Sign in required' },
      403: { description: 'Wrong role or origin' },
      404: { description: 'Record unavailable' },
      409: { description: 'Duplicate, expired, inactive, conflicting time or invalid transition' },
    },
  };
}
const parameters = [{ name: 'id', in: 'path', required: true, schema: uuid }];
export const bookingPaths = {
  '/bookings': {
    get: operation('List my bookings and history'),
    post: operation('Request a service within my event', 201, {
      eventId: uuid,
      packageId: uuid,
      ...interval,
    }),
  },
  '/bookings/{id}/accept': {
    parameters,
    post: operation('Accept an unexpired offer and reserve its resource'),
  },
  '/bookings/{id}/cancel': { parameters, post: operation('Cancel my unconfirmed request') },
  '/bookings/{id}/cancellations': {
    parameters,
    post: operation('Request cancellation of a confirmed service', 201, { reason }),
  },
  '/admin/bookings/{id}/cancellations/{requestId}/decision': {
    parameters: [...parameters, { ...parameters[0], name: 'requestId' }],
    post: operation(
      'Approve or reject a pending cancellation. Rejection requires a customer-visible note.',
      200,
      {
        decision: { type: 'string', enum: ['APPROVED', 'REJECTED'] },
        note: reason,
      },
      ['decision'],
    ),
  },
  '/admin/bookings': { get: operation('Review requests and booking history') },
  '/admin/bookings/{id}/verify': { parameters, post: operation('Begin checking with the shop') },
  '/admin/bookings/{id}/availability': {
    parameters,
    get: operation('Check eligible teams for the requested interval'),
  },
  '/admin/bookings/{id}/offer': {
    parameters,
    post: operation('Issue a verified quote without reserving time', 200, {
      resourceId: uuid,
      priceUsd: { type: 'string', example: '120.50' },
      shopVerified: { type: 'boolean', enum: [true] },
    }),
  },
  '/admin/bookings/{id}/reject': {
    parameters,
    post: operation('Decline a request before offering', 200, { reason }),
  },
  '/admin/bookings/{id}/complete': { parameters, post: operation('Mark fulfilled after the service ends') },
  '/admin/bookings/blocks': {
    get: operation('List resources and manual blocks'),
    post: operation('Block an unavailable interval', 201, { resourceId: uuid, ...interval, reason }),
  },
  '/admin/bookings/blocks/{id}': { parameters, delete: operation('Release a manual block', 204) },
};
