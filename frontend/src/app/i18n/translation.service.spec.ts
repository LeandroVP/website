import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { isLanguage, preferredLanguage, TranslationService } from './translation.service';

describe('isLanguage', () => {
  it('only accepts the languages the site has', () => {
    expect(isLanguage('de')).toBe(true);
    expect(isLanguage('fr')).toBe(false);
    expect(isLanguage(undefined)).toBe(false);
  });
});

describe('preferredLanguage', () => {
  afterEach(() => vi.restoreAllMocks());
  const browserSpeaks = (...languages: string[]) => vi.spyOn(navigator, 'languages', 'get').mockReturnValue(languages);

  it('is German when the browser lists German FIRST', () => {
    browserSpeaks('de-CH', 'de', 'en');
    expect(preferredLanguage()).toBe('de');
  });

  it('is English when English comes first, even if German is also listed', () => {
    browserSpeaks('en-US', 'en', 'de');
    expect(preferredLanguage()).toBe('en');
  });

  it('is English for any other language', () => {
    browserSpeaks('fr-CH', 'fr');
    expect(preferredLanguage()).toBe('en');
    browserSpeaks();
    expect(preferredLanguage()).toBe('en');
  });
});

describe('TranslationService', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('starts in English for an English browser and gives the English text', () => {
    const service = TestBed.inject(TranslationService);

    expect(service.language()).toBe('en');
    expect(service.t('nav.contact')).toBe('Contact');
  });

  it('starts in German for a German browser, without saving anything', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['de-CH']);

    expect(TestBed.inject(TranslationService).language()).toBe('de');
    expect(localStorage.getItem('language')).toBeNull();
  });

  it('starts with the saved choice, which wins over the browser', () => {
    localStorage.setItem('language', 'de');

    expect(TestBed.inject(TranslationService).language()).toBe('de');
  });

  it('changes the language and remembers it', () => {
    const service = TestBed.inject(TranslationService);

    service.use('de');

    expect(service.t('nav.contact')).toBe('Kontakt');
    expect(localStorage.getItem('language')).toBe('de');
  });

  it('keeps <html lang> in step with the language', async () => {
    const service = TestBed.inject(TranslationService);
    TestBed.tick();
    expect(document.documentElement.lang).toBe('en');

    service.language.set('de');
    TestBed.tick();
    expect(document.documentElement.lang).toBe('de');
  });
});
