import { governancePaths } from '../governance/openapi';
import { coordinationPaths } from '../coordination/openapi';
import { budgetPaths } from '../budget/openapi';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { catalogFields } from './admin';
import { bookingPaths } from '../booking/openapi';
import { planningPaths } from '../planning/openapi';

export function installDocs(app: NestExpressApplication) {
  const paths: Record<string, unknown> = {
    ...planningPaths,
    ...bookingPaths,
    ...budgetPaths,
    ...coordinationPaths,
    ...governancePaths,
  };
  const responses = {
    '200': { description: 'Success' },
    '400': { description: 'Invalid input' },
    '404': { description: 'Unavailable record' },
  };
  const id = { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } };
  const state = { type: 'boolean' },
    text = { type: 'string' },
    selection = { type: 'array', items: id.schema };
  const security = [{ session: [] }];
  const staffResponses = {
    ...responses,
    '401': { description: 'Sign in required' },
    '403': { description: 'Administrator and valid Origin required' },
    '409': { description: 'Conflict. Reload and retry.' },
  };
  paths['/admin/catalog'] = {
    get: { summary: 'Read catalog for administration', security, responses: staffResponses },
  };
  paths['/admin/catalog/photos/{id}'] = {
    get: { summary: 'Preview uploaded photo', parameters: [id], security, responses: staffResponses },
  };
  for (const [type, keys] of Object.entries(catalogFields)) {
    const properties = Object.fromEntries(
      keys.map((k) => [
        k,
        k.endsWith('Ids')
          ? selection
          : ['active', 'published'].includes(k)
            ? state
            : k === 'shop_id'
              ? id.schema
              : text,
      ]),
    );
    const schema = {
      type: 'object',
      additionalProperties: false,
      properties,
      required: keys.filter((k) => k !== 'url' && k !== 'location_km'),
    };
    const content: Record<string, unknown> = { 'application/json': { schema } };
    if (type === 'media')
      content['multipart/form-data'] = {
        schema: {
          type: 'object',
          required: ['metadata', 'photo'],
          properties: {
            metadata: { type: 'string', description: 'JSON media metadata' },
            photo: { type: 'string', format: 'binary' },
          },
        },
      };
    const requestBody = { required: true, content };
    paths['/admin/catalog/' + type] = {
      post: {
        summary: 'Create ' + type,
        security,
        requestBody,
        responses: { ...staffResponses, '201': { description: 'Created' } },
      },
    };
    paths['/admin/catalog/' + type + '/{id}'] = {
      parameters: [id],
      put: { summary: 'Replace ' + type, security, requestBody, responses: staffResponses },
      delete: { summary: 'Deactivate and retain record', security, responses: staffResponses },
    };
  }
  for (const route of ['categories', 'shops', 'packages', 'shops/{id}', 'packages/{id}', 'photos/{id}']) {
    const parameters = route.includes('{id}')
      ? [id]
      : ['shops', 'packages'].includes(route)
        ? ['q', 'category', 'location', 'min', 'max', 'page', 'size'].map((name) => ({
            name,
            in: 'query',
            schema: text,
          }))
        : [];
    paths['/catalog/' + route] = { get: { summary: 'Public catalog ' + route, parameters, responses } };
  }
  const spec = {
    openapi: '3.0.3',
    info: { title: 'Wedding Management', version: '3.0' },
    servers: [{ url: '/api' }],
    paths,
    components: { securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: 'wm_session' } } },
  };
  const http = app.getHttpAdapter().getInstance();
  http.get('/api/openapi.json', (_req: unknown, res: import('express').Response) => res.json(spec));
  app.useStaticAssets(require('swagger-ui-dist').getAbsoluteFSPath(), {
    prefix: '/api/docs-assets/',
    index: false,
  });
  http.get('/api/docs', (_req: unknown, res: import('express').Response) =>
    res
      .type('html')
      .send(
        '<!doctype html><html lang="en"><title>Wedding Management API</title><link rel="stylesheet" href="/api/docs-assets/swagger-ui.css"><div id="api"></div><script src="/api/docs-assets/swagger-ui-bundle.js"></script><script>SwaggerUIBundle({dom_id:"#api",url:"/api/openapi.json",validatorUrl:null})</script></html>',
      ),
  );
}
