/** Maximum size of one embedded image, once decoded: 2 MiB (see `Image` in docs/openapi.yaml). */
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

export type ImageContentType = 'image/png' | 'image/jpeg';

export type ImageCheck =
  | { ok: true; bytes: Buffer }
  | { ok: false; reason: 'invalid-base64' | 'too-large' | 'content-mismatch' };

const STRICT_BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);

function hasSignature(bytes: Buffer, contentType: ImageContentType): boolean {
  const signature = contentType === 'image/png' ? PNG_SIGNATURE : JPEG_SIGNATURE;
  return bytes.length >= signature.length && bytes.subarray(0, signature.length).equals(signature);
}

/**
 * Validates an embedded image: strict standard base64, at most 2 MiB decoded, and real content
 * (file signature) matching the declared type. The declared type alone is never trusted.
 */
export function checkImage(contentType: ImageContentType, data: string): ImageCheck {
  if (!STRICT_BASE64.test(data)) {
    return { ok: false, reason: 'invalid-base64' };
  }
  const bytes = Buffer.from(data, 'base64');
  if (bytes.length > MAX_IMAGE_BYTES) {
    return { ok: false, reason: 'too-large' };
  }
  if (!hasSignature(bytes, contentType)) {
    return { ok: false, reason: 'content-mismatch' };
  }
  return { ok: true, bytes };
}
