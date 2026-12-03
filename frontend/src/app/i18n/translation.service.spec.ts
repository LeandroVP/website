import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { isLanguage, languageInUrl, preferredLanguage, TranslationService } from './translation.service';

describe('languageInUrl', () => {
  it('reads the language from the first part of the address', () => {
    expect(languageInUrl('/de')).toBe('de');
    expect(languageInUrl('/en')).toBe('en');
    expect(languageInUrl('/de#projects')).toBe('de');
    expect(languageInUrl('/en?x=1')).toBe('en');
    expect(languageInUrl('/de/')).toBe('de');
  });

  it('says null when the address has no language', () => {
    expect(languageInUrl('/')).toBeNull();
    expect(languageInUrl('/whatever')).toBeNull();
    expect(languageInUrl('/fr')).toBeNull();
    expect(languageInUrl('')).toBeNull();
  });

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
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: ':lang', children: [] }])] });
  });

  it('starts in English and gives the English text', () => {
    const service = TestBed.inject(TranslationService);

    expect(service.language()).toBe('en');
    expect(service.t('nav.contact')).toBe('Contact');
  });

  it('follows the address: /de makes it German, and back to /en makes it English again', async () => {
    const service = TestBed.inject(TranslationService);
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/de');
    expect(service.language()).toBe('de');
    expect(service.t('nav.contact')).toBe('Kontakt');

    await router.navigateByUrl('/en#projects');
    expect(service.language()).toBe('en');
    expect(service.t('nav.contact')).toBe('Contact');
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
