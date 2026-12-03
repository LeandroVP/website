import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslationService } from '../i18n/translation.service';
import { Home } from './home';

describe('Home', () => {
  let fixture: ComponentFixture<Home>;
  let page: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(Home);
    await fixture.whenStable();
    page = fixture.nativeElement as HTMLElement;
  });

  it('has exactly one main title', () => {
    expect(page.querySelectorAll('h1')).toHaveLength(1);
  });

  it('has the parts of the page: hero, experience, projects, about and contact', () => {
    expect(page.querySelector('.hero')).not.toBeNull();
    for (const id of ['experience', 'projects', 'about', 'contact']) {
      expect(page.querySelector(`section#${id}`), `section #${id}`).not.toBeNull();
    }
  });

  it('every link of the header leads to a section that exists', () => {
    const links = Array.from(page.querySelectorAll('header nav.main-nav a'));
    expect(links).toHaveLength(4);
    for (const link of links) {
      // The fragment is "projects" in <a fragment="projects">; Angular writes it as "#projects" in the href.
      const id = link.getAttribute('href')!.split('#')[1];
      expect(page.querySelector(`#${id}`), `target of "${link.textContent}"`).not.toBeNull();
    }
  });

  it('links to GitHub and LinkedIn', () => {
    const hrefs = Array.from(page.querySelectorAll('#contact a')).map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('https://github.com/LeandroVP');
    expect(hrefs).toContain('https://www.linkedin.com/in/leandro-vega-palma/');
  });

  it('shows three projects, one of them this website', () => {
    const titles = Array.from(page.querySelectorAll('.card h3')).map((h) => h.textContent);
    expect(titles).toHaveLength(3);
    expect(titles).toContain('This website');
  });

  it('lists the technologies of every project as chips', () => {
    const cards = Array.from(page.querySelectorAll('.card'));
    for (const card of cards) {
      expect(card.querySelectorAll('.chips li').length, card.querySelector('h3')?.textContent ?? '').toBeGreaterThan(0);
    }
  });

  it('groups the skills by area, and shows the languages', () => {
    const groups = Array.from(page.querySelectorAll('.skill-group h4')).map((h) => h.textContent);
    expect(groups).toEqual([
      'Front end and mobile',
      'Back end and data',
      'DevOps and tooling',
      'Engineering practices',
      'AI-assisted development',
      'Leadership and collaboration',
      'Languages',
    ]);
  });

  it('describes the work experience', () => {
    const job = page.querySelector('#experience .job')!;
    expect(job.querySelector('h3')?.textContent).toBe('Collana IT Group');
    expect(job.querySelectorAll('.points li').length).toBeGreaterThan(0);
    expect(page.querySelector('#experience .education')?.textContent).toContain('Universidad de Granada');
  });

  it('changes every text when the language changes, without building the page again', async () => {
    const title = page.querySelector('#experience-title')!;
    expect(title.textContent).toBe('Experience');

    TestBed.inject(TranslationService).language.set('de');
    await fixture.whenStable();

    // The very same element is still there: the page was not reloaded or re-created, only its text changed.
    expect(page.querySelector('#experience-title')).toBe(title);
    expect(title.textContent).toBe('Berufserfahrung');
    expect(page.querySelector('.hello')?.textContent).toBe('Hallo, ich bin');
    expect(page.querySelector('.main-nav')?.getAttribute('aria-label')).toBe('Hauptnavigation');
  });

  it('shows no English left over when it is German', async () => {
    TestBed.inject(TranslationService).language.set('de');
    await fixture.whenStable();

    const text = page.textContent ?? '';
    for (const english of ['Experience', 'Projects', 'Contact me', 'Hi, I', 'Skills', 'Work certificates']) {
      expect(text, `"${english}"`).not.toContain(english);
    }
  });

  it('shows a portrait with a description, in both languages, and a reserved size', async () => {
    const portrait = page.querySelector<HTMLImageElement>('.portrait')!;
    expect(portrait.getAttribute('alt')).toBe('Portrait of Leandro Vega Palma');
    expect(portrait.getAttribute('width')).toBe('640'); // size is reserved, so the page does not jump
    expect(portrait.getAttribute('height')).toBe('640');
    expect(portrait.getAttribute('src')).toContain('portrait-640.webp');
    expect(portrait.getAttribute('srcset')).toContain('portrait-320.webp 320w');
    expect(portrait.getAttribute('fetchpriority')).toBe('high'); // it is the first big thing on the page

    TestBed.inject(TranslationService).language.set('de');
    await fixture.whenStable();
    expect(portrait.getAttribute('alt')).toBe('Porträt von Leandro Vega Palma');
  });

  // --- guards: things that must never be on this page ---

  it('has no placeholder text left', () => {
    const text = page.textContent ?? '';
    expect(text).not.toMatch(/Your (headline|story|first|second)|Your · tools|Two sentences/);
  });

  it('does not publish private details (email, phone number, birth year)', () => {
    const text = page.textContent ?? '';
    expect(text, 'an email address').not.toMatch(/@/);
    expect(text, 'a phone number').not.toMatch(/\+\d|\d[\d ]{8,}/);
    expect(text, 'the birth year').not.toContain('1996');
  });
});
