import Fastify, { type FastifyInstance } from 'fastify';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: process.env['NODE_ENV'] !== 'test',
    // Detrás de Caddy: usar la IP real del cliente (para el rate limiting).
    trustProxy: true,
  });

  // Todos los endpoints cuelgan de /api (ver `servers` en docs/openapi.yaml).
  await app.register(
    async (api) => {
      api.get('/health', async () => ({ status: 'ok' as const }));
    },
    { prefix: '/api' },
  );

  return app;
}
