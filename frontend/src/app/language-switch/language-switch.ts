import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe } from '../i18n/translate.pipe';
import { Language, TranslationService } from '../i18n/translation.service';

interface LanguageOption {
  code: Language;
  short: string; // what the button shows
  name: string; // the language's own name (an English speaker needs to recognise "Deutsch")
}

const OPTIONS: LanguageOption[] = [
  { code: 'en', short: 'EN', name: 'English' },
  { code: 'de', short: 'DE', name: 'Deutsch' },
];

/**
 * EN | DE. The language you are reading is shown as plain text, the other one is a link to the other address
 * (/en or /de). It is a router link, not a page load: the app stays alive and only the texts change, and the section
 * you were reading stays where it is.
 */
@Component({
  selector: 'app-language-switch',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './language-switch.html',
  styleUrl: './language-switch.css',
})
export class LanguageSwitch {
  protected readonly current = inject(TranslationService).language;
  protected readonly options = OPTIONS;

  // The part of the address after "#" (for example "projects"), so the link keeps the visitor's place.
  protected readonly fragment = toSignal(inject(ActivatedRoute).fragment, { initialValue: null });
}
