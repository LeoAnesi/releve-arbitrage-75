import '@angular/compiler';
import '@testing-library/jest-dom/vitest';
import { registerLocaleData } from '@angular/common';
import fr from '@angular/common/locales/fr';
import { getTestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { afterEach, beforeEach } from 'vitest';

import { apiFactice, reinitialiserApi } from './api-factice';

registerLocaleData(fr);
getTestBed().initTestEnvironment(BrowserTestingModule, platformBrowserTesting());

// L'interface lit `window.api` dès son chargement : le pont d'Electron doit déjà être là.
Object.defineProperty(window, 'api', { value: apiFactice });

beforeEach(reinitialiserApi);
afterEach(() => getTestBed().resetTestingModule());
