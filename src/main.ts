import { bootstrapApplication } from '@angular/platform-browser';
import { DateAdapter, MAT_DATE_LOCALE, provideNativeDateAdapter } from '@angular/material/core';
import { registerLocaleData } from '@angular/common';
import fr from '@angular/common/locales/fr';
import { LOCALE_ID } from '@angular/core';
import { App } from './app/app';
import { DateFr } from './app/date-fr';

registerLocaleData(fr);

bootstrapApplication(App, {
  providers: [
    { provide: LOCALE_ID, useValue: 'fr' },
    { provide: MAT_DATE_LOCALE, useValue: 'fr-FR' },
    provideNativeDateAdapter(),
    { provide: DateAdapter, useClass: DateFr },
  ],
}).catch((e) => console.error(e));
