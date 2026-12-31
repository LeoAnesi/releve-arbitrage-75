import { TestBed } from '@angular/core/testing';
import { expect, it } from 'vitest';

import { DateFr } from '../../src/app/date-fr';

const adaptateur = () => {
  TestBed.configureTestingModule({ providers: [DateFr] });

  return TestBed.inject(DateFr);
};

it.each(['5/9/2026', '05/09/2026', '05.09.2026', '05-09-2026', ' 05 09 2026 '])(
  'lit « %s » dans l’ordre français',
  (saisie) => expect(adaptateur().parse(saisie)).toEqual(new Date(2026, 8, 5)),
);
it.each(['31/02/2026', '05/13/2026', '2026-09-05', 'demain'])('refuse « %s »', (saisie) => {
  const a = adaptateur();
  const lue = a.parse(saisie);
  expect(lue !== null && a.isValid(lue)).toBe(false);
  expect(lue).not.toBeNull();
});
it('laisse un champ vide sans date', () => {
  const a = adaptateur();
  expect(a.parse('  ')).toBeNull();
  expect(a.parse(null)).toBeNull();
});
it('commence la semaine le lundi', () => expect(adaptateur().getFirstDayOfWeek()).toBe(1));
