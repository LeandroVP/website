import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { StatusDot } from './status-dot/status-dot';

@Component({
  imports: [RouterOutlet, StatusDot],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = signal('frontend');
}
