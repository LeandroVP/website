import Fastify, { type FastifyInstance } from 'fastify';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: process.env['NODE_ENV'] !== 'test',
    // Behind Caddy: use the client's real IP (for rate limiting).
    trustProxy: true,
  });

  // All endpoints live under /api (see `servers` in docs/openapi.yaml).
  await app.register(
    async (api) => {
      api.get('/health', async () => ({ status: 'ok' as const }));
    },
    { prefix: '/api' },
  );

  return app;
}
