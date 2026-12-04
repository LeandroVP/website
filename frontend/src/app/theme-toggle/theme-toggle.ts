import { DOCUMENT } from '@angular/common';
import { Component, effect, inject, signal } from '@angular/core';
import { TranslatePipe } from '../i18n/translate.pipe';

type Theme = 'light' | 'dark';

const STORAGE_KEY = 'theme';

/**
 * A button that switches between light and dark mode. The choice is written on <html> as data-theme (the colors in
 * styles/tokens.css react to it) and remembered in the browser, so it survives a reload.
 */
@Component({
  selector: 'app-theme-toggle',
  imports: [TranslatePipe],
  template: `
    <button
      type="button"
      class="toggle"
      [attr.aria-label]="(theme() === 'dark' ? 'theme.toLight' : 'theme.toDark') | t"
      (click)="toggle()"
    >
      <span aria-hidden="true">{{ theme() === 'dark' ? '☀' : '☾' }}</span>
    </button>
  `,
  styleUrl: './theme-toggle.css',
})
export class ThemeToggle {
  // Angular's DOCUMENT instead of the global "document", so it also works where there is no browser (server rendering).
  // defaultView is the browser window, and it is null on the server: then there is no saved choice and no system setting.
  private readonly document = inject(DOCUMENT);
  private readonly window = this.document.defaultView;

  protected readonly theme = signal<Theme>(this.initialTheme());

  constructor() {
    effect(() => (this.document.documentElement.dataset['theme'] = this.theme()));
  }

  // Only the visitor's click is saved (not the system default), so "follow my system" keeps working until they choose.
  protected toggle(): void {
    const next: Theme = this.theme() === 'dark' ? 'light' : 'dark';
    this.theme.set(next);
    this.window?.localStorage.setItem(STORAGE_KEY, next);
  }

  /** What the visitor chose last time, or else what their system prefers. */
  private initialTheme(): Theme {
    const saved = this.window?.localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    return this.window?.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
}
