import { describe, expect, it } from 'vitest';

import { libellePeriode, periodePour, saisonDe, versHeure } from '../shared/periode';

describe('périodes', () => {
  it('calcule les raccourcis, y compris en janvier', () => {
    const janvier = new Date(2027, 0, 5);
    expect(periodePour('mois', janvier, 2026)).toEqual({ debut: '2027-01-01', fin: '2027-01-05' });
    expect(periodePour('moisDernier', janvier, 2026)).toEqual({
      debut: '2026-12-01',
      fin: '2026-12-31',
    });
    expect(periodePour('saison', janvier, 2026)).toEqual({
      debut: '2026-09-01',
      fin: '2027-01-05',
    });
    expect(saisonDe(janvier)).toBe(2026);
    expect(saisonDe(new Date(2027, 6, 1))).toBe(2027);
  });
  it('borne la saison à ses dates', () => {
    const saison = { debut: '2026-09-01', fin: '2026-09-01' };
    expect(periodePour('saison', new Date(2026, 7, 31), 2026)).toEqual(saison);
    expect(periodePour('saison', new Date(2027, 6, 1), 2026).fin).toBe('2027-06-30');
    expect(periodePour('saison', new Date(2027, 5, 30), 2026).fin).toBe('2027-06-30');
  });
  it('change de saison au 1er juillet', () => {
    expect(saisonDe(new Date(2027, 5, 30))).toBe(2026);
    expect(saisonDe(new Date(2027, 11, 31))).toBe(2027);
  });
  it('nomme chaque mois et distingue les années', () => {
    const noms = Array.from({ length: 12 }, (_, i) => {
      const mois = `2026-${String(i + 1).padStart(2, '0')}-01`;

      return libellePeriode({ debut: mois, fin: mois });
    });
    expect(noms).toEqual(
      [
        'Janvier',
        'Février',
        'Mars',
        'Avril',
        'Mai',
        'Juin',
        'Juillet',
        'Août',
        'Septembre',
        'Octobre',
        'Novembre',
        'Décembre',
      ].map((m) => `${m} 2026`),
    );
    expect(libellePeriode({ debut: '2025-12-01', fin: '2026-12-31' })).toBe(
      'Décembre 2025 à décembre 2026',
    );
  });
  it('écrit l’heure sur deux chiffres', () => {
    expect(versHeure(new Date(2026, 0, 1, 9, 5))).toBe('09:05');
  });
  it('écrit « Mois de »', () => {
    expect(libellePeriode({ debut: '2026-12-01', fin: '2026-12-31' })).toBe('Décembre 2026');
    expect(libellePeriode({ debut: '2026-09-01', fin: '2026-12-31' })).toBe(
      'Septembre à décembre 2026',
    );
    expect(libellePeriode({ debut: '2026-09-01', fin: '2027-01-05' })).toBe(
      'Septembre 2026 à janvier 2027',
    );
  });
});
