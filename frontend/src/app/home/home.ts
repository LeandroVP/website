import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';

// The three things the page can be showing.
type Status = 'checking' | 'ok' | 'down';

@Component({
  selector: 'app-home',
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  private readonly http = inject(HttpClient);

  // A "signal" is a value the template watches: when it changes, the page updates itself.
  protected readonly status = signal<Status>('checking');

  constructor() {
    // Ask the back end. Anything other than {"status":"ok"} counts as "down".
    this.http.get<{ status: string }>('/api/health').subscribe({
      next: (body) => this.status.set(body.status === 'ok' ? 'ok' : 'down'),
      error: () => this.status.set('down'),
    });
  }
}
// throwaway CI test
