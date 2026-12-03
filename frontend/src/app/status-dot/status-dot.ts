import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, exhaustMap, map, of, timeout, timer } from 'rxjs';
import { MessageKey, TranslationService } from '../i18n/translation.service';

// The three things the dot can be showing.
type State = 'checking' | 'ok' | 'down';

// The text is not only for the title tooltip: screen readers read it, so the status is never "just a color".
// The texts themselves are in src/app/i18n (en.json, de.json): here only the name of each one.
const LABEL_KEYS: Record<State, MessageKey> = {
  checking: 'status.checking',
  ok: 'status.ok',
  down: 'status.down',
};

// How often the back end is asked again, and how long one answer may take. The timeout is shorter than the
// interval, so a check that hangs is declared "down" before the next one starts.
const CHECK_EVERY_MS = 10_000;
const ANSWER_TIMEOUT_MS = 5_000;

@Component({
  selector: 'app-status-dot',
  templateUrl: './status-dot.html',
  styleUrl: './status-dot.css',
})
export class StatusDot {
  private readonly http = inject(HttpClient);
  private readonly translation = inject(TranslationService);

  // A "signal" is a value the template watches: when it changes, the page updates itself.
  // It starts as 'checking' and never goes back to it: afterwards the dot keeps showing the last known state
  // while the next check is running, so it does not flicker grey every 10 seconds.
  protected readonly state = signal<State>('checking');
  // A "computed" is a value derived from other signals: it is recalculated by itself when `state` changes.
  protected readonly label = computed(() => this.translation.t(LABEL_KEYS[this.state()]));

  constructor() {
    // timer(0, N): "do it now, and then every N milliseconds", until the component is destroyed.
    timer(0, CHECK_EVERY_MS)
      .pipe(
        // One check at a time: if one is still running when the next tick arrives, that tick is skipped.
        exhaustMap(() =>
          this.http.get<{ status: string }>('/api/health').pipe(
            timeout(ANSWER_TIMEOUT_MS),
            // Anything other than {"status":"ok"} counts as "down".
            map((body): State => (body.status === 'ok' ? 'ok' : 'down')),
            // Any error (no connection, 502, timeout...) also counts as "down". Catching it HERE, inside
            // the check, is what keeps the timer alive: an error that escaped would end the whole stream.
            catchError(() => of<State>('down')),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.state.set(state));
  }
}
