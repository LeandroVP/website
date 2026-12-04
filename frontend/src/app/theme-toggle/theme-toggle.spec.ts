import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ThemeToggle } from './theme-toggle';

describe('ThemeToggle', () => {
  let fixture: ComponentFixture<ThemeToggle>;
  let button: HTMLButtonElement;

  async function create(): Promise<void> {
    fixture = TestBed.createComponent(ThemeToggle);
    await fixture.whenStable();
    button = (fixture.nativeElement as HTMLElement).querySelector('button')!;
  }

  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset['theme'];
  });

  it('switches the theme on <html> and remembers the choice', async () => {
    localStorage.setItem('theme', 'light');
    await create();
    expect(document.documentElement.dataset['theme']).toBe('light');

    button.click();
    await fixture.whenStable();
    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(localStorage.getItem('theme')).toBe('dark');

    button.click();
    await fixture.whenStable();
    expect(document.documentElement.dataset['theme']).toBe('light');
    expect(localStorage.getItem('theme')).toBe('light');
  });

  it('starts with the saved choice', async () => {
    localStorage.setItem('theme', 'dark');
    await create();
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });

  it('does not save anything until the visitor clicks', async () => {
    await create();
    expect(localStorage.getItem('theme')).toBeNull();
  });

  it('says what it will do, not what it is', async () => {
    localStorage.setItem('theme', 'light');
    await create();
    expect(button.getAttribute('aria-label')).toBe('Switch to dark mode');
    button.click();
    await fixture.whenStable();
    expect(button.getAttribute('aria-label')).toBe('Switch to light mode');
  });
});
