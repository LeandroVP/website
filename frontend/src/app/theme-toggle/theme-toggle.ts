import { Component, effect, signal } from '@angular/core';
import { TranslatePipe } from '../i18n/translate.pipe';

type Theme = 'light' | 'dark';

const STORAGE_KEY = 'theme';

/** What the visitor chose last time, or else what their system prefers. */
function initialTheme(): Theme {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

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
  protected readonly theme = signal<Theme>(initialTheme());

  constructor() {
    effect(() => (document.documentElement.dataset['theme'] = this.theme()));
  }

  // Only the visitor's click is saved (not the system default), so "follow my system" keeps working until they choose.
  protected toggle(): void {
    const next: Theme = this.theme() === 'dark' ? 'light' : 'dark';
    this.theme.set(next);
    localStorage.setItem(STORAGE_KEY, next);
  }
}
