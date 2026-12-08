import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./home/home').then((m) => m.Home) },

  // Anything else (a typo, an old link) goes back to the start.
  { path: '**', redirectTo: '' },
];
