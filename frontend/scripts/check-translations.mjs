// Checks the German translation file against the English one. Run it with: npm run i18n:check
//
// The production build already fails when a text has NO entry in messages.de.xlf. This script covers what the build
// lets through silently: an entry with an empty or missing German text (the page would quietly show English), a
// "ß" (this site uses Swiss spelling, "ss"), an inline link or tag that got lost, and entries that no longer exist.
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

/** id -> { source, target } for every <unit> of an XLIFF 2.0 file. */
function units(xlf) {
  const result = new Map();
  for (const [, id, body] of xlf.matchAll(/<unit id="([^"]+)">([\s\S]*?)<\/unit>/g)) {
    result.set(id, {
      source: body.match(/<source>([\s\S]*?)<\/source>/)?.[1] ?? '',
      target: body.match(/<target>([\s\S]*?)<\/target>/)?.[1] ?? null,
    });
  }
  return result;
}

const placeholders = (text) => [...text.matchAll(/<pc id="(\d+)"/g)].map((m) => m[1]).join(',');

const english = units(read('../src/locale/messages.xlf'));
const german = units(read('../src/locale/messages.de.xlf'));
const problems = [];

for (const [id, { source }] of english) {
  const unit = german.get(id);
  if (!unit) {
    problems.push(`${id}: missing in messages.de.xlf`);
  } else if (unit.target === null || unit.target.trim() === '') {
    problems.push(`${id}: the German text is empty`);
  } else {
    if (unit.target.includes('ß')) problems.push(`${id}: contains "ß" (Swiss spelling uses "ss")`);
    if (placeholders(source) !== placeholders(unit.target)) {
      problems.push(`${id}: inline links/tags differ from the English text`);
    }
  }
}
for (const id of german.keys()) {
  if (!english.has(id)) problems.push(`${id}: in messages.de.xlf but not in messages.xlf (obsolete: remove it)`);
}

if (problems.length > 0) {
  console.error(`Translation check failed (${problems.length}):\n - ${problems.join('\n - ')}`);
  process.exit(1);
}
console.log(`Translations OK: ${english.size} texts, all translated to German.`);
