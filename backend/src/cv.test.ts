import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.ts';
import { MAX_BODY_BYTES } from './limits.ts';

const validCv = {
  template: 'classic',
  basics: { name: 'Ada Lovelace', email: 'ada@example.com' },
};

describe('POST /api/cv', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp({ rateLimit: false });
  });
  afterAll(async () => {
    await app.close();
  });

  const post = (payload: unknown, headers: Record<string, string> = {}) =>
    app.inject({
      method: 'POST',
      url: '/api/cv',
      headers: { 'content-type': 'application/json', ...headers },
      payload: typeof payload === 'string' ? payload : JSON.stringify(payload),
    });

  it('accepts a valid CV (501 until PDF generation exists)', async () => {
    const res = await post(validCv);
    expect(res.statusCode).toBe(501);
    expect(res.headers['content-type']).toContain('application/problem+json');
  });

  it('accepts the minimal CV without template', async () => {
    const res = await post({ basics: { name: 'Ada' } });
    expect(res.statusCode).toBe(501);
  });

  it('rejects a missing required field with its path', async () => {
    const res = await post({ template: 'classic' });
    expect(res.statusCode).toBe(400);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.json().errors).toContainEqual(expect.objectContaining({ path: 'basics' }));
  });

  it('rejects unknown properties instead of silently dropping them', async () => {
    const res = await post({ ...validCv, admin: true });
    expect(res.statusCode).toBe(400);
    expect(res.json().errors).toContainEqual({ path: 'admin', message: 'is not allowed' });
  });

  it('rejects an invalid email and reports the nested path', async () => {
    const res = await post({ basics: { name: 'Ada', email: 'not-an-email' } });
    expect(res.statusCode).toBe(400);
    expect(res.json().errors).toContainEqual(expect.objectContaining({ path: 'basics.email' }));
  });

  it('rejects values outside the allowed enum and limits', async () => {
    expect((await post({ ...validCv, template: 'fancy' })).statusCode).toBe(400);
    expect((await post({ basics: { name: 'x'.repeat(101) } })).statusCode).toBe(400);
    expect((await post({ basics: { name: '' } })).statusCode).toBe(400);
    const tooManyJobs = Array.from({ length: 21 }, () => ({ name: 'ACME' }));
    expect((await post({ ...validCv, work: tooManyJobs })).statusCode).toBe(400);
  });

  it('reports the index of the failing array item', async () => {
    const res = await post({ ...validCv, work: [{ name: 'ACME' }, { position: 'Dev' }] });
    expect(res.statusCode).toBe(400);
    expect(res.json().errors).toContainEqual(expect.objectContaining({ path: 'work.1.name' }));
  });

  it('validates partial dates', async () => {
    const ok = await post({ ...validCv, work: [{ name: 'ACME', startDate: '2024-03' }] });
    expect(ok.statusCode).toBe(501);
    const bad = await post({ ...validCv, work: [{ name: 'ACME', startDate: '03/2024' }] });
    expect(bad.statusCode).toBe(400);
  });

  it('does not coerce types', async () => {
    const res = await post({ basics: { name: 123 } });
    expect(res.statusCode).toBe(400);
  });

  it('rejects a body that is not JSON', async () => {
    const res = await post('{ this is not json');
    expect(res.statusCode).toBe(400);
    expect(res.headers['content-type']).toContain('application/problem+json');
  });

  it('rejects a non application/json content type with 415', async () => {
    const res = await post('name=Ada', { 'content-type': 'text/plain' });
    expect(res.statusCode).toBe(415);
    expect(res.headers['content-type']).toContain('application/problem+json');
  });

  it('rejects a body above the size limit with 413', async () => {
    const payload = JSON.stringify({ basics: { name: 'Ada', summary: 'x'.repeat(MAX_BODY_BYTES) } });
    const res = await post(payload);
    expect(res.statusCode).toBe(413);
    expect(res.json().status).toBe(413);
  });

  it('never echoes request content back (privacy)', async () => {
    const secret = 'SECRET-PERSONAL-DATA-12345';
    // Invalid value: the error names the field, never the submitted value.
    const invalid = await post({ basics: { name: 'Ada', email: secret } });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.payload).not.toContain(secret);
    // Malformed JSON: parser messages can quote the input, so they must not be forwarded.
    const malformed = await post(`{"basics": {"name": "${secret}"`);
    expect(malformed.statusCode).toBe(400);
    expect(malformed.payload).not.toContain(secret);
  });
});

describe('unknown routes', () => {
  it('answers 404 as problem+json', async () => {
    const app = await buildApp({ rateLimit: false });
    const res = await app.inject({ method: 'GET', url: '/api/nope' });
    expect(res.statusCode).toBe(404);
    expect(res.headers['content-type']).toContain('application/problem+json');
    await app.close();
  });
});
