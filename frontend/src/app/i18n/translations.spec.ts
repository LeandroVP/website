import de from './de.json';
import en from './en.json';

// These tests guard the two translation files. (A MISSING German key does not even compile: see translation.service.ts.)
describe('the translation files', () => {
  const entries = (file: Record<string, string>) => Object.entries(file);

  it('have exactly the same keys in English and German', () => {
    expect(Object.keys(de).sort()).toEqual(Object.keys(en).sort());
  });

  it('have no empty text', () => {
    for (const [name, file] of [['en', en], ['de', de]] as const) {
      for (const [key, text] of entries(file)) expect(text.trim(), `${name}: ${key}`).not.toBe('');
    }
  });

  it('use Swiss spelling in German: "ss", never "ß"', () => {
    for (const [key, text] of entries(de)) expect(text, key).not.toContain('ß');
  });

  it('contain no markup or leftover placeholders (the template owns the markup)', () => {
    for (const file of [en, de]) {
      for (const [key, text] of entries(file)) expect(text, key).not.toMatch(/[<>]|\{\{|\{\d|&\w+;/);
    }
  });

  it('do not just copy the English into the German file', () => {
    // Short texts such as "Languages" may legitimately be the same in both; a whole sentence must not be.
    for (const [key, english] of entries(en)) {
      if (english.split(' ').length >= 4) {
        expect(de[key as keyof typeof de], `${key} looks untranslated`).not.toBe(english);
      }
    }
  });

  it('do not publish private details (an email, a phone number, the birth year) in any language', () => {
    for (const [name, file] of [['en', en], ['de', de]] as const) {
      for (const [key, text] of entries(file)) {
        expect(text, `${name}: ${key}`).not.toMatch(/@/);
        expect(text, `${name}: ${key}`).not.toMatch(/\+\d|\d[\d ]{8,}/);
        expect(text, `${name}: ${key}`).not.toContain('1996');
      }
    }
  });
});
