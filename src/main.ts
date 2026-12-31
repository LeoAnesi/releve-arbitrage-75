import { registerLocaleData } from '@angular/common';
import fr from '@angular/common/locales/fr';
import { bootstrapApplication } from '@angular/platform-browser';

import { App } from './app/app';
import { FOURNISSEURS } from './app/fournisseurs';

registerLocaleData(fr);

bootstrapApplication(App, { providers: FOURNISSEURS }).catch((e) => console.error(e));
