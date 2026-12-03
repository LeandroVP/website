// Checks the images in public/ before they are published. Run it with: npm run images:check
//
// A photo straight from a phone carries a lot of private data (camera model, the exact date and time, often the GPS
// position) and is far too big for a web page. This fails if an image in public/:
//   - contains EXIF or XMP metadata,
//   - still has a camera file name (PXL_..., IMG_..., DSC...), which also reveals when it was taken,
//   - is heavier than MAX_KB.
// To prepare a photo: crop it, resize it and export it again (for example as WebP) WITHOUT copying the metadata.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../public/', import.meta.url));
const MAX_KB = 300;
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif']);
const CAMERA_NAME = /^(PXL|IMG|DSC|DJI|MVIMG|PHOTO|WP|SAM|P)[_-]?\d{4,}/i;

function* files(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else yield path;
  }
}

/** Which kinds of metadata a file contains: a list such as ["EXIF", "XMP"]. */
function metadataIn(buffer, extension) {
  const found = new Set();

  if (extension === '.jpg' || extension === '.jpeg') {
    // A JPEG is a series of segments: 0xFF, marker, 2-byte length, data. Metadata lives in APP1 (0xE1).
    let offset = 2;
    while (offset + 4 < buffer.length && buffer[offset] === 0xff) {
      const marker = buffer[offset + 1];
      if (marker === 0xda) break; // start of the picture data: no more headers
      const length = buffer.readUInt16BE(offset + 2);
      if (marker === 0xe1) {
        const head = buffer.toString('latin1', offset + 4, offset + 4 + 30);
        if (head.startsWith('Exif')) found.add('EXIF');
        if (head.includes('ns.adobe.com/xap')) found.add('XMP');
      }
      offset += 2 + length;
    }
  } else if (extension === '.png') {
    // A PNG is a series of chunks: 4-byte length, 4-byte type, data, 4-byte checksum.
    let offset = 8;
    while (offset + 8 <= buffer.length) {
      const length = buffer.readUInt32BE(offset);
      const type = buffer.toString('ascii', offset + 4, offset + 8);
      if (type === 'eXIf') found.add('EXIF');
      if (type === 'iTXt' && buffer.toString('latin1', offset + 8, offset + 8 + 20).startsWith('XML:com.adobe.xmp')) {
        found.add('XMP');
      }
      offset += 12 + length;
    }
  } else if (extension === '.webp') {
    // A WebP is a RIFF file: after a 12-byte header, chunks of 4-byte type, 4-byte length, data.
    let offset = 12;
    while (offset + 8 <= buffer.length) {
      const type = buffer.toString('ascii', offset, offset + 4);
      const length = buffer.readUInt32LE(offset + 4);
      if (type === 'EXIF') found.add('EXIF');
      if (type === 'XMP ') found.add('XMP');
      offset += 8 + length + (length % 2);
    }
  }
  return [...found];
}

const problems = [];
let checked = 0;
for (const path of files(ROOT)) {
  const extension = extname(path).toLowerCase();
  if (!IMAGE_EXTENSIONS.has(extension)) continue;
  checked++;
  const name = relative(ROOT, path).replaceAll('\\', '/');

  const metadata = metadataIn(readFileSync(path), extension);
  if (metadata.length > 0) problems.push(`${name}: contains ${metadata.join(' and ')} metadata (camera, date, maybe GPS)`);
  if (CAMERA_NAME.test(basename(path))) problems.push(`${name}: still has a camera file name (it reveals the date): rename it`);
  const kb = statSync(path).size / 1024;
  if (kb > MAX_KB) problems.push(`${name}: ${kb.toFixed(0)} KB is heavier than ${MAX_KB} KB: resize or compress it`);
}

if (problems.length > 0) {
  console.error(`Image check failed (${problems.length}):\n - ${problems.join('\n - ')}`);
  process.exit(1);
}
console.log(`Images OK: ${checked} image(s) checked, no metadata, sensible names and sizes.`);
