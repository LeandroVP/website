import { DOCUMENT } from '@angular/common';
import { effect, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';
import de from './de.json';
import en from './en.json';

/** The languages of the site. Each one is a file in this folder (en.json, de.json) and an address (/en, /de). */
export const LANGUAGES = ['en', 'de'] as const;
export type Language = (typeof LANGUAGES)[number];

/** The name of a text, such as "hero.headline". English is the reference: a typo in a template does not compile. */
export type MessageKey = keyof typeof en;

// Both files are bundled into the app (they are small), so switching language needs no download and no reload.
// Typing the German file as "the same keys as English" makes a MISSING German text a compile error.
const DICTIONARIES: Record<Language, Record<MessageKey, string>> = { en, de };

export function isLanguage(value: string | undefined): value is Language {
  return (LANGUAGES as readonly string[]).includes(value ?? '');
}

/** "/de#projects" -> "de", "/whatever" -> null */
export function languageInUrl(url: string): Language | null {
  const first = url.split(/[/?#]/)[1];
  return isLanguage(first) ? first : null;
}

/** The language a first-time visitor should see: German if the browser's first language is German, else English. */
export function preferredLanguage(): Language {
  return typeof navigator !== 'undefined' && navigator.languages?.[0]?.toLowerCase().startsWith('de') ? 'de' : 'en';
}

@Injectable({ providedIn: 'root' })
export class TranslationService {
  private readonly document = inject(DOCUMENT);

  /**
   * The language being shown. A "signal" is a value the page watches: when it changes, every text that uses it
   * changes by itself, without reloading anything.
   */
  readonly language = signal<Language>('en');

  constructor() {
    // The ADDRESS decides the language: /en or /de. The language switch is just a link to the other address.
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        map((event) => languageInUrl(event.urlAfterRedirects)),
        filter((language) => language !== null),
        takeUntilDestroyed(),
      )
      .subscribe((language) => this.language.set(language));

    // Screen readers and the browser's own translation need <html lang="..."> to match the text.
    effect(() => {
      this.document.documentElement.lang = this.language();
    });
  }

  /** The text for a key, in the current language. */
  t(key: MessageKey): string {
    return DICTIONARIES[this.language()][key];
  }
}
