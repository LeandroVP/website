import { Component, effect, inject, signal } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { RouterOutlet } from '@angular/router';
import { TranslationService } from './i18n/translation.service';
import { StatusDot } from './status-dot/status-dot';

@Component({
  imports: [RouterOutlet, StatusDot],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = signal('frontend');

  constructor() {
    const translation = inject(TranslationService); // created here, so it follows the address from the very start
    const meta = inject(Meta);

    // The text search engines show under the title. index.html has the English one as a fallback; this replaces it,
    // and again whenever the language changes.
    effect(() => {
      meta.updateTag({ name: 'description', content: translation.t('meta.description') });
    });
  }
}
