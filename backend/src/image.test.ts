import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.ts';
import { checkImage, MAX_IMAGE_BYTES } from './image.ts';

// 1x1 PNG.
const PNG_1X1 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const jpegBase64 = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]).toString('base64');

function pngOfSize(bytes: number): string {
  return Buffer.concat([Buffer.from(pngSignature), Buffer.alloc(bytes - pngSignature.length)]).toString('base64');
}

describe('checkImage', () => {
  it('accepts a real PNG and a JPEG signature', () => {
    expect(checkImage('image/png', PNG_1X1).ok).toBe(true);
    expect(checkImage('image/jpeg', jpegBase64).ok).toBe(true);
  });

  it('rejects content that does not match the declared type', () => {
    expect(checkImage('image/jpeg', PNG_1X1)).toEqual({ ok: false, reason: 'content-mismatch' });
    expect(checkImage('image/png', jpegBase64)).toEqual({ ok: false, reason: 'content-mismatch' });
    const text = Buffer.from('this is not an image').toString('base64');
    expect(checkImage('image/png', text)).toEqual({ ok: false, reason: 'content-mismatch' });
  });

  it('rejects anything that is not strict base64', () => {
    for (const bad of ['!!!!', 'abc', `data:image/png;base64,${PNG_1X1}`, `${PNG_1X1}\n`, 'ab=c', 'a b c d']) {
      expect(checkImage('image/png', bad)).toEqual({ ok: false, reason: 'invalid-base64' });
    }
  });

  it('enforces the 2 MiB limit on the decoded size', () => {
    expect(checkImage('image/png', pngOfSize(MAX_IMAGE_BYTES)).ok).toBe(true);
    expect(checkImage('image/png', pngOfSize(MAX_IMAGE_BYTES + 1))).toEqual({ ok: false, reason: 'too-large' });
  });
});

describe('POST /api/cv with a photo', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp({ rateLimit: false });
  });
  afterAll(async () => {
    await app.close();
  });

  const withPhoto = (contentType: string, data: string) =>
    app.inject({
      method: 'POST',
      url: '/api/cv',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ basics: { name: 'Ada', photo: { contentType, data } } }),
    });

  it('accepts a valid photo (501 until PDF generation exists)', async () => {
    expect((await withPhoto('image/png', PNG_1X1)).statusCode).toBe(501);
    expect((await withPhoto('image/jpeg', jpegBase64)).statusCode).toBe(501);
  });

  it('rejects an unsupported image type via the schema', async () => {
    const res = await withPhoto('image/gif', PNG_1X1);
    expect(res.statusCode).toBe(400);
    expect(res.json().errors).toContainEqual(expect.objectContaining({ path: 'basics.photo.contentType' }));
  });

  it('rejects a PNG declared as JPEG with the path of the data field', async () => {
    const res = await withPhoto('image/jpeg', PNG_1X1);
    expect(res.statusCode).toBe(400);
    expect(res.json().errors).toContainEqual({
      path: 'basics.photo.data',
      message: 'does not match the declared content type',
    });
  });

  it('rejects invalid base64', async () => {
    const res = await withPhoto('image/png', 'not base64!!');
    expect(res.statusCode).toBe(400);
  });

  it('answers 413 for an image just over 2 MiB decoded', async () => {
    const res = await withPhoto('image/png', pngOfSize(MAX_IMAGE_BYTES + 1));
    expect(res.statusCode).toBe(413);
    expect(res.json().detail).toContain('2 MB');
  });

  it('answers 413 (not 400) when the base64 string is longer than the schema allows', async () => {
    // 2.9M characters: above the schema maxLength (2,796,204) but under the 3 MiB body limit.
    const res = await withPhoto('image/png', 'A'.repeat(2_900_000));
    expect(res.statusCode).toBe(413);
  });
});
