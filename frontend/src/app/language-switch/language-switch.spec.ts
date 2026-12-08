import { TestBed } from '@angular/core/testing';
import { TranslationService } from '../i18n/translation.service';
import { LanguageSwitch } from './language-switch';

describe('LanguageSwitch', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  async function render() {
    const fixture = TestBed.createComponent(LanguageSwitch);
    await fixture.whenStable();
    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  it('in English: EN is the current language and DE is a button', async () => {
    const { root } = await render();

    expect(root.querySelector('.current')?.textContent?.trim()).toBe('EN');
    expect(root.querySelector('.current')?.getAttribute('aria-current')).toBe('true');
    expect(root.querySelector('button')?.textContent?.trim()).toBe('DE');
  });

  it('switches language when clicked, and back again', async () => {
    const { fixture, root } = await render();

    root.querySelector('button')!.click();
    await fixture.whenStable();
    expect(TestBed.inject(TranslationService).language()).toBe('de');
    expect(root.querySelector('.current')?.textContent?.trim()).toBe('DE');

    root.querySelector('button')!.click();
    await fixture.whenStable();
    expect(TestBed.inject(TranslationService).language()).toBe('en');
  });

  it('names the languages for assistive technology, in the language of the page', async () => {
    const { fixture, root } = await render();
    const button = root.querySelector('button')!;
    expect(button.getAttribute('aria-label')).toBe('Deutsch'); // a language's own name
    expect(button.getAttribute('lang')).toBe('de');
    expect(root.querySelector('nav')?.getAttribute('aria-label')).toBe('Language');

    button.click();
    await fixture.whenStable();
    expect(root.querySelector('nav')?.getAttribute('aria-label')).toBe('Sprache');
  });
});
