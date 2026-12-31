import type { EnvironmentProviders, Provider } from '@angular/core';
import { LOCALE_ID } from '@angular/core';
import { DateAdapter, MAT_DATE_LOCALE, provideNativeDateAdapter } from '@angular/material/core';

import { DateFr } from './date-fr';

/** Dates et montants à la française. */
export const FOURNISSEURS: (Provider | EnvironmentProviders)[] = [
  { provide: LOCALE_ID, useValue: 'fr' },
  { provide: MAT_DATE_LOCALE, useValue: 'fr-FR' },
  provideNativeDateAdapter(),
  { provide: DateAdapter, useClass: DateFr },
];
