import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Home } from './home';

describe('Home', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Home],
      // The testing backend intercepts requests: nothing goes to the network.
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  async function render() {
    const fixture = TestBed.createComponent(Home);
    await fixture.whenStable();
    return fixture;
  }

  it('shows OK when the back end answers', async () => {
    const fixture = await render();
    http.expectOne('/api/health').flush({ status: 'ok' });
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).querySelector('.status')?.textContent).toBe('OK');
  });

  it('shows :( when the back end cannot be reached', async () => {
    const fixture = await render();
    http.expectOne('/api/health').error(new ProgressEvent('error'));
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).querySelector('.status')?.textContent).toBe(':(');
  });

  it('shows :( when the answer is not what we expect', async () => {
    const fixture = await render();
    http.expectOne('/api/health').flush('<html>not the API</html>');
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).querySelector('.status')?.textContent).toBe(':(');
  });
});
