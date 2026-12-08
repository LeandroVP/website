// Prepares the build for GitHub Pages. Run it through: npm run build:pages
//
// GitHub Pages only serves files: there is no server (like Caddy) to answer every address with index.html. So this
// writes one HTML file per address, all loading the same app:
//   - en.html and de.html, which Pages serves at /en and /de,
//   - 404.html, served for any other address (the app then redirects to a language).
// Each language file also gets what search engines and link previews read WITHOUT running JavaScript: language,
// description, the address of the other language (hreflang) and the preview card (Open Graph).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The public address, with the trailing slash. Its path (/website/) must match --base-href in package.json.
const SITE_URL = 'https://leandrovp.github.io/website/';
const NAME = 'Leandro Vega Palma';

const root = new URL('../', import.meta.url);
const output = new URL('dist/frontend/browser/', root);
const template = readFileSync(new URL('index.html', output), 'utf8');

/** Replaces something that must be there: if Angular changes its output, fail loudly instead of publishing it wrong. */
function replace(html, pattern, replacement) {
  if (!pattern.test(html)) throw new Error(`pages.mjs: ${pattern} was not found in the built index.html`);
  return html.replace(pattern, () => replacement);
}

const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

function pageFor(language, address) {
  const texts = JSON.parse(readFileSync(new URL(`src/app/i18n/${language}.json`, root), 'utf8'));
  const description = escape(texts['meta.description']);
  const tags = [
    `<link rel="canonical" href="${SITE_URL}${address}">`,
    `<link rel="alternate" hreflang="en" href="${SITE_URL}en">`,
    `<link rel="alternate" hreflang="de" href="${SITE_URL}de">`,
    `<link rel="alternate" hreflang="x-default" href="${SITE_URL}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${NAME}">`,
    `<meta property="og:description" content="${description}">`,
    `<meta property="og:url" content="${SITE_URL}${address}">`,
    `<meta property="og:locale" content="${language === 'de' ? 'de_CH' : 'en_GB'}">`,
    `<meta property="og:image" content="${SITE_URL}images/social-preview.jpg">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${NAME}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
  ];

  let html = replace(template, /<html lang="[a-z]+"/, `<html lang="${language}"`);
  html = replace(html, /<meta name="description" content="[^"]*">/, `<meta name="description" content="${description}">`);
  return replace(html, /<\/head>/, `  ${tags.join('\n  ')}\n</head>`);
}

writeFileSync(new URL('en.html', output), pageFor('en', 'en'));
writeFileSync(new URL('de.html', output), pageFor('de', 'de'));
writeFileSync(new URL('index.html', output), pageFor('en', '')); // the bare address: the app picks the language
writeFileSync(new URL('404.html', output), replace(template, /<\/head>/, '  <meta name="robots" content="noindex">\n</head>'));

console.log(`GitHub Pages files written to ${fileURLToPath(output)} (index, en, de, 404) for ${SITE_URL}`);
