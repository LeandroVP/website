import { Routes } from '@angular/router';
import { isLanguage, preferredLanguage } from './i18n/translation.service';

export const routes: Routes = [
  // The bare address goes to the visitor's language. (In production Caddy does this first, on the server, from the
  // browser's language header; this covers `npm start`, where there is no Caddy.)
  { path: '', pathMatch: 'full', redirectTo: () => preferredLanguage() },

  // /en and /de are ONE route with a language parameter. Because /en -> /de stays on the same route, Angular keeps the
  // page alive and only the texts change: no reload, no flicker, and the scroll position stays.
  {
    path: ':lang',
    canMatch: [(_route, segments) => isLanguage(segments[0]?.path)],
    loadComponent: () => import('./home/home').then((m) => m.Home),
  },

  // Anything else (a typo, an old link) goes to the visitor's language too. It must name the language itself: the router
  // does not follow a second redirect, so redirecting to '' would leave an empty page.
  { path: '**', redirectTo: () => `/${preferredLanguage()}` },
];
