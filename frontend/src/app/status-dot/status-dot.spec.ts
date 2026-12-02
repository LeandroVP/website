import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { StatusDot } from './status-dot';

const CHECK_EVERY_MS = 10_000; // must match the component
const ANSWER_TIMEOUT_MS = 5_000; // must match the component

describe('StatusDot', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    // Time is fake: instead of really waiting 10 seconds, the tests "move the clock" forward.
    vi.useFakeTimers();
    await TestBed.configureTestingModule({
      imports: [StatusDot],
      // The testing backend intercepts requests: nothing goes to the network.
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => vi.useRealTimers());

  async function render() {
    const fixture = TestBed.createComponent(StatusDot);
    await vi.advanceTimersByTimeAsync(0); // the first check starts right away
    return fixture;
  }

  // The back end answers the check that is waiting.
  function answer(respond: (request: TestRequest) => void) {
    respond(http.expectOne('/api/health'));
  }

  // Moves the clock forward: the component's timer fires and the next check starts.
  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

  // What the user (and a screen reader) gets: the state of the dot and its text.
  function read(fixture: ComponentFixture<StatusDot>) {
    fixture.detectChanges();
    const el = (fixture.nativeElement as HTMLElement).querySelector('.status')!;
    return { state: el.getAttribute('data-state'), label: el.textContent?.trim() };
  }

  it('is grey until the first answer arrives', async () => {
    const fixture = await render();

    expect(read(fixture)).toEqual({ state: 'checking', label: 'Checking the back end…' });
  });

  it('turns green when the back end answers', async () => {
    const fixture = await render();
    answer((r) => r.flush({ status: 'ok' }));

    expect(read(fixture)).toEqual({ state: 'ok', label: 'Back end reachable' });
  });

  it('turns red when the back end cannot be reached', async () => {
    const fixture = await render();
    answer((r) => r.error(new ProgressEvent('error')));

    expect(read(fixture)).toEqual({ state: 'down', label: 'Back end not reachable' });
  });

  it('turns red when the answer is not what we expect', async () => {
    const fixture = await render();
    answer((r) => r.flush('<html>not the API</html>'));

    expect(read(fixture).state).toBe('down');
  });

  it('turns green again when the back end comes back', async () => {
    const fixture = await render();
    answer((r) => r.error(new ProgressEvent('error')));
    expect(read(fixture).state).toBe('down');

    await wait(CHECK_EVERY_MS);
    answer((r) => r.flush({ status: 'ok' }));

    expect(read(fixture).state).toBe('ok');
  });

  it('turns red when the back end goes away later', async () => {
    const fixture = await render();
    answer((r) => r.flush({ status: 'ok' }));
    expect(read(fixture).state).toBe('ok');

    await wait(CHECK_EVERY_MS);
    answer((r) => r.error(new ProgressEvent('error')));

    expect(read(fixture).state).toBe('down');
  });

  it('keeps the last state while the next check is running (no grey flicker)', async () => {
    const fixture = await render();
    answer((r) => r.flush({ status: 'ok' }));

    await wait(CHECK_EVERY_MS); // the next check has started, and nobody has answered it yet

    expect(read(fixture).state).toBe('ok');
  });

  it('turns red when a check never gets an answer', async () => {
    const fixture = await render();
    answer((r) => r.flush({ status: 'ok' }));

    await wait(CHECK_EVERY_MS); // a new check starts and hangs...
    await wait(ANSWER_TIMEOUT_MS); // ...until the timeout gives up on it

    expect(read(fixture).state).toBe('down');
  });

  it('stops checking once it is destroyed', async () => {
    const fixture = await render();
    answer((r) => r.flush({ status: 'ok' }));

    fixture.destroy();
    await wait(CHECK_EVERY_MS * 3);

    http.expectNone('/api/health');
  });
});
