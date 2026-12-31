import { describe, expect, it } from 'vitest';

import {
  nomDuFichier,
  verifierLignes,
  verifierPeriode,
  verifierReglages,
  verifierSignature,
} from '../electron/demandes';
import type { LigneReleve, Reglages } from '../shared/types';

const ligne = (plus: Partial<LigneReleve> = {}): LigneReleve => ({
  id: '1',
  rencontre: 'A - B',
  competition: 'U18M',
  date: '2026-11-15',
  heure: '12:00',
  lieu: '',
  joue: true,
  montant: 50,
  ...plus,
});
const reglages = (plus: Partial<Reglages['tarifs']> = {}, saison: number | null = null) => ({
  tarifs: { indemnite: 40, deplacement: 10, nonJoue: 10, ...plus },
  saison,
});

describe('période', () => {
  it('accepte une période, même d’un seul jour', () => {
    expect(() => verifierPeriode({ debut: '2026-09-01', fin: '2026-12-31' })).not.toThrow();
    expect(() => verifierPeriode({ debut: '2026-09-01', fin: '2026-09-01' })).not.toThrow();
  });
  it.each([
    ['2026-09-02', '2026-09-01'],
    ['01/09/2026', '2026-09-01'],
    ['2026-09-01', '2026-09-1'],
    ['x2026-09-01', '2026-10-01'],
    ['2026-09-01x', '2026-10-01'],
  ])('refuse du %s au %s', (debut, fin) => {
    expect(() => verifierPeriode({ debut, fin })).toThrow("La période choisie n'est pas valide.");
  });
});

describe('lignes', () => {
  it('accepte un montant nul', () => {
    expect(() => verifierLignes([ligne(), ligne({ montant: 0 })])).not.toThrow();
  });
  it('refuse une liste vide', () => {
    expect(() => verifierLignes([])).toThrow('Choisis au moins un match à déclarer.');
  });
  it.each([
    { date: '15/11/2026' },
    { heure: '9:00' },
    { heure: '12:000' },
    { heure: '112:00' },
    { montant: -1 },
    { montant: NaN },
    { montant: Infinity },
  ])('refuse %o', (plus) => {
    expect(() => verifierLignes([ligne(), ligne(plus)])).toThrow(
      'Date, heure ou montant invalide pour « A - B ».',
    );
  });
});

describe('réglages', () => {
  it('ne garde que les champs connus', () => {
    const recu = { ...reglages({ nonJoue: 0 }, 2026), intrus: 1 };
    expect(verifierReglages(recu)).toEqual(reglages({ nonJoue: 0 }, 2026));
    expect(verifierReglages(reglages())).toEqual(reglages());
  });
  it.each([{ indemnite: -1 }, { deplacement: NaN }, { nonJoue: Infinity }])(
    'refuse le tarif %o',
    (plus) => {
      expect(() => verifierReglages(reglages(plus))).toThrow(
        'Les tarifs doivent être des montants positifs.',
      );
    },
  );
  it('borne la saison', () => {
    for (const s of [2000, 2100]) expect(verifierReglages(reglages({}, s)).saison).toBe(s);
    for (const s of [1999, 2101, 2026.5]) {
      expect(() => verifierReglages(reglages({}, s))).toThrow("La saison n'est pas valide.");
    }
  });
});

describe('signature', () => {
  it('accepte un PNG ou son retrait', () => {
    expect(() => verifierSignature(null)).not.toThrow();
    expect(() => verifierSignature('data:image/png;base64,iVBORw0KGgo=')).not.toThrow();
  });
  it.each([
    'data:image/svg+xml;base64,AAAA',
    'data:image/png;base64,',
    'data:image/png;base64,AA"><script>',
    ' data:image/png;base64,AA',
  ])('refuse %s', (image) => {
    expect(() => verifierSignature(image)).toThrow(
      "Cette image de signature n'est pas utilisable.",
    );
  });
});

it('propose un nom de fichier sans caractère gênant', () => {
  expect(nomDuFichier("D'ÉMO / ALIX", { debut: '2026-12-01', fin: '2026-12-31' })).toBe(
    'Releve_frais_arbitrage_D_ÉMO_ALIX_2026-12.pdf',
  );
  expect(nomDuFichier('ALIX', { debut: '2026-09-01', fin: '2026-12-31' })).toBe(
    'Releve_frais_arbitrage_ALIX_2026-09-01_2026-12-31.pdf',
  );
});
