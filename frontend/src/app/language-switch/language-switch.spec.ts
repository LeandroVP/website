import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { TranslationService } from '../i18n/translation.service';
import { LanguageSwitch } from './language-switch';

describe('LanguageSwitch', () => {
  async function render() {
    await TestBed.configureTestingModule({
      imports: [LanguageSwitch],
      providers: [provideRouter([{ path: ':lang', children: [] }])],
    }).compileComponents();
    const fixture = TestBed.createComponent(LanguageSwitch);
    await fixture.whenStable();
    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  it('in English: EN is the current language and DE is a link to the German address', async () => {
    const { root } = await render();

    expect(root.querySelector('.current')?.textContent?.trim()).toBe('EN');
    expect(root.querySelector('.current')?.getAttribute('aria-current')).toBe('true');
    const link = root.querySelector('a')!;
    expect(link.textContent?.trim()).toBe('DE');
    expect(link.getAttribute('href')).toBe('/de');
  });

  it('in German: DE is the current language and EN is a link to the English address', async () => {
    const { fixture, root } = await render();
    TestBed.inject(TranslationService).language.set('de');
    await fixture.whenStable();

    expect(root.querySelector('.current')?.textContent?.trim()).toBe('DE');
    expect(root.querySelector('a')?.textContent?.trim()).toBe('EN');
    expect(root.querySelector('a')?.getAttribute('href')).toBe('/en');
  });

  it('keeps the visitor in the same section when switching', async () => {
    const { fixture, root } = await render();
    await TestBed.inject(Router).navigateByUrl('/en#projects');
    await fixture.whenStable();

    expect(root.querySelector('a')?.getAttribute('href')).toBe('/de#projects');
  });

  it('switches language when clicked, as a navigation inside the app (no page load)', async () => {
    const { fixture, root } = await render();
    root.querySelector<HTMLAnchorElement>('a')!.click();
    await fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/de');
    expect(TestBed.inject(TranslationService).language()).toBe('de');
    expect(root.querySelector('.current')?.textContent?.trim()).toBe('DE');
  });

  it('names the languages for assistive technology, in the language of the page', async () => {
    const { fixture, root } = await render();
    const link = root.querySelector('a')!;
    expect(link.getAttribute('aria-label')).toBe('Deutsch'); // a language's own name
    expect(link.getAttribute('lang')).toBe('de');
    expect(link.getAttribute('hreflang')).toBe('de');
    expect(root.querySelector('nav')?.getAttribute('aria-label')).toBe('Language');

    TestBed.inject(TranslationService).language.set('de');
    await fixture.whenStable();
    expect(root.querySelector('nav')?.getAttribute('aria-label')).toBe('Sprache');
  });
});
