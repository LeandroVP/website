import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Home } from './home';

describe('Home', () => {
  let page: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(Home);
    await fixture.whenStable();
    page = fixture.nativeElement as HTMLElement;
  });

  it('has exactly one main title', () => {
    expect(page.querySelectorAll('h1')).toHaveLength(1);
  });

  it('has the four parts of the page: hero, projects, about and contact', () => {
    expect(page.querySelector('.hero')).not.toBeNull();
    for (const id of ['projects', 'about', 'contact']) {
      expect(page.querySelector(`section#${id}`), `section #${id}`).not.toBeNull();
    }
  });

  it('every link of the header leads to a section that exists', () => {
    const links = Array.from(page.querySelectorAll('header nav a'));
    expect(links).toHaveLength(3);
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
});
