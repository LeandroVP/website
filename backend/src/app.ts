import Fastify, { type FastifyInstance } from 'fastify';
import { cvRoutes } from './cv.ts';
import { MAX_BODY_BYTES } from './limits.ts';
import { loadSchema } from './openapi.ts';
import { registerProblemHandlers } from './problem.ts';

export interface AppOptions {
  /** Path to the OpenAPI contract (defaults to docs/openapi.yaml). */
  openapiPath?: string;
}

export async function buildApp(options: AppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: process.env['NODE_ENV'] !== 'test',
    // Behind Caddy: use the client's real IP (for rate limiting).
    trustProxy: true,
    bodyLimit: MAX_BODY_BYTES,
    ajv: {
      customOptions: {
        // Fastify defaults silently strip unknown properties and coerce types; the contract says
        // `additionalProperties: false`, so unknown properties must be rejected instead.
        removeAdditional: false,
        coerceTypes: false,
        useDefaults: true,
        allErrors: true,
      },
    },
  });

  registerProblemHandlers(app);

  // The API only speaks JSON. Fastify parses text/plain by default, which would turn a wrong
  // Content-Type into a confusing validation error instead of the 415 promised by the contract.
  app.removeContentTypeParser('text/plain');

  const cvRequestSchema = await loadSchema('CvRequest', options.openapiPath);

  // All endpoints live under /api (see `servers` in docs/openapi.yaml).
  await app.register(
    async (api) => {
      api.get('/health', async () => ({ status: 'ok' as const }));
      await api.register(cvRoutes(cvRequestSchema));
    },
    { prefix: '/api' },
  );

  return app;
}
