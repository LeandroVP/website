import { Component, inject } from '@angular/core';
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
 * EN | DE. The language you are reading is shown as plain text, the other one is a button. Only the texts change: no
 * reload, and the section you were reading stays where it is.
 */
@Component({
  selector: 'app-language-switch',
  imports: [TranslatePipe],
  templateUrl: './language-switch.html',
  styleUrl: './language-switch.css',
})
export class LanguageSwitch {
  protected readonly translation = inject(TranslationService);
  protected readonly options = OPTIONS;
}
