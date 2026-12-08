import { DOCUMENT } from '@angular/common';
import { effect, inject, Injectable, signal } from '@angular/core';
import de from './de.json';
import en from './en.json';

/** The languages of the site. Each one is a file in this folder (en.json, de.json). */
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

const STORAGE_KEY = 'language';

/** The language a first-time visitor should see: German if the browser's first language is German, else English. */
export function preferredLanguage(): Language {
  return typeof navigator !== 'undefined' && navigator.languages?.[0]?.toLowerCase().startsWith('de') ? 'de' : 'en';
}

@Injectable({ providedIn: 'root' })
export class TranslationService {
  private readonly document = inject(DOCUMENT);

  // null on a server, where there is no browser: then nothing is saved or read.
  private readonly window = this.document.defaultView;

  /**
   * The language being shown. A "signal" is a value the page watches: when it changes, every text that uses it
   * changes by itself, without reloading anything. It starts with the visitor's last choice, or else the browser's.
   */
  readonly language = signal<Language>(this.initialLanguage());

  constructor() {
    // Screen readers and the browser's own translation need <html lang="..."> to match the text.
    effect(() => {
      this.document.documentElement.lang = this.language();
    });
  }

  /** The visitor's choice. Only a choice is saved, so until then the browser's language keeps deciding. */
  use(language: Language): void {
    this.language.set(language);
    this.window?.localStorage.setItem(STORAGE_KEY, language);
  }

  private initialLanguage(): Language {
    const saved = this.window?.localStorage.getItem(STORAGE_KEY) ?? undefined;
    return isLanguage(saved) ? saved : preferredLanguage();
  }

  /** The text for a key, in the current language. */
  t(key: MessageKey): string {
    return DICTIONARIES[this.language()][key];
  }
}
