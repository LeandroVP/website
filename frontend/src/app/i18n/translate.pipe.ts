import { inject, Pipe, PipeTransform } from '@angular/core';
import { MessageKey, TranslationService } from './translation.service';

/**
 * Use in a template: {{ 'hero.headline' | t }} or [attr.aria-label]="'nav.label' | t".
 * The key is checked while compiling, so a typo is an error, not a blank spot on the page.
 *
 * It is "impure" on purpose: Angular normally calls a pipe again only when its input changes, but here the same key
 * must give a different text when the LANGUAGE changes. The lookup is a cheap read from a small table.
 */
@Pipe({ name: 't', pure: false })
export class TranslatePipe implements PipeTransform {
  private readonly translation = inject(TranslationService);

  transform(key: MessageKey): string {
    return this.translation.t(key);
  }
}
