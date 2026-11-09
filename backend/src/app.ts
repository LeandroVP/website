import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import { cvRoutes } from './cv.ts';
import { MAX_BODY_BYTES } from './limits.ts';
import { loadSchema } from './openapi.ts';
import { registerProblemHandlers } from './problem.ts';
import { type RateLimitConfig, rateLimitFromEnv } from './rate-limit.ts';

export interface AppOptions {
  /** Path to the OpenAPI contract (defaults to docs/openapi.yaml). */
  openapiPath?: string;
  /** Per-IP rate limit for `POST /api/cv`. Defaults to the environment; `false` disables it. */
  rateLimit?: RateLimitConfig | false;
}

export async function buildApp(options: AppOptions = {}): Promise<FastifyInstance> {
  const limit = options.rateLimit ?? rateLimitFromEnv();

  const app = Fastify({
    logger: process.env['NODE_ENV'] !== 'test',
    // Behind Caddy: the client IP comes from X-Forwarded-For, which Caddy sets itself. The back end must
    // therefore never be reachable directly from outside (no published port), or the header could be forged.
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

  if (limit) {
    // Only routes that opt in with `config.rateLimit` are limited (health checks must never be).
    await app.register(rateLimit, {
      global: false,
      errorResponseBuilder: () => Object.assign(new Error('Rate limit exceeded'), { statusCode: 429 }),
    });
  }

  const cvRequestSchema = await loadSchema('CvRequest', options.openapiPath);

  // All endpoints live under /api (see `servers` in docs/openapi.yaml).
  await app.register(
    async (api) => {
      api.get('/health', async () => ({ status: 'ok' as const }));
      await api.register(cvRoutes(cvRequestSchema, limit));
    },
    { prefix: '/api' },
  );

  return app;
}
