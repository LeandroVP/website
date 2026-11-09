import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.ts';
import { rateLimitFromEnv } from './rate-limit.ts';

const validCv = JSON.stringify({ basics: { name: 'Ada' } });

describe('rate limiting of POST /api/cv', () => {
  let app: FastifyInstance | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  const post = (remoteAddress: string, payload = validCv) =>
    app!.inject({
      method: 'POST',
      url: '/api/cv',
      remoteAddress,
      headers: { 'content-type': 'application/json' },
      payload,
    });

  it('answers 429 as problem+json with Retry-After once the limit is exceeded', async () => {
    app = await buildApp({ rateLimit: { max: 3, timeWindowMs: 60_000 } });

    for (let i = 0; i < 3; i++) {
      expect((await post('10.0.0.1')).statusCode).toBe(501);
    }
    const res = await post('10.0.0.1');
    expect(res.statusCode).toBe(429);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    expect(res.json()).toMatchObject({ status: 429, title: 'Too Many Requests' });
  });

  it('counts each client IP separately', async () => {
    app = await buildApp({ rateLimit: { max: 1, timeWindowMs: 60_000 } });

    expect((await post('10.0.0.1')).statusCode).toBe(501);
    expect((await post('10.0.0.1')).statusCode).toBe(429);
    expect((await post('10.0.0.2')).statusCode).toBe(501);
  });

  it('counts invalid requests too, so malformed spam cannot bypass the limit', async () => {
    app = await buildApp({ rateLimit: { max: 2, timeWindowMs: 60_000 } });

    expect((await post('10.0.0.1', '{ nope')).statusCode).toBe(400);
    expect((await post('10.0.0.1', '{ nope')).statusCode).toBe(400);
    expect((await post('10.0.0.1')).statusCode).toBe(429);
  });

  it('never limits the health check', async () => {
    app = await buildApp({ rateLimit: { max: 1, timeWindowMs: 60_000 } });

    for (let i = 0; i < 5; i++) {
      const res = await app.inject({ method: 'GET', url: '/api/health', remoteAddress: '10.0.0.1' });
      expect(res.statusCode).toBe(200);
    }
  });

  it('can be disabled', async () => {
    app = await buildApp({ rateLimit: false });
    for (let i = 0; i < 20; i++) {
      expect((await post('10.0.0.1')).statusCode).toBe(501);
    }
  });
});

describe('rateLimitFromEnv', () => {
  it('has sensible defaults', () => {
    expect(rateLimitFromEnv({})).toEqual({ max: 10, timeWindowMs: 60_000 });
  });

  it('reads RATE_LIMIT_MAX and RATE_LIMIT_WINDOW_SECONDS', () => {
    expect(rateLimitFromEnv({ RATE_LIMIT_MAX: '30', RATE_LIMIT_WINDOW_SECONDS: '120' })).toEqual({
      max: 30,
      timeWindowMs: 120_000,
    });
  });

  it('fails fast on invalid values instead of silently using a default', () => {
    for (const bad of ['0', '-1', '1.5', 'abc']) {
      expect(() => rateLimitFromEnv({ RATE_LIMIT_MAX: bad })).toThrow(/RATE_LIMIT_MAX/);
    }
    expect(() => rateLimitFromEnv({ RATE_LIMIT_WINDOW_SECONDS: '0' })).toThrow(/RATE_LIMIT_WINDOW_SECONDS/);
  });
});
