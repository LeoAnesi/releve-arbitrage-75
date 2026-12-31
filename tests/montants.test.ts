import { describe, expect, it } from 'vitest';

import { calculerMontants, lignesDuReleve } from '../shared/montants';
import type { LigneRecap } from '../shared/types';

const TARIFS = { indemnite: 40, deplacement: 10, nonJoue: 10 };
const ligne = (
  id: string,
  heure: string,
  lieu = 'Gymnase Poliveau',
  plus: Partial<LigneRecap> = {},
): LigneRecap => ({
  id,
  heure,
  lieu,
  date: '2026-11-15',
  rencontre: id,
  competition: 'U18M',
  statut: 'joue',
  dejaDeclare: false,
  montantManuel: null,
  ...plus,
});
const montants = (...l: LigneRecap[]) => [...calculerMontants(l, TARIFS).values()];

describe('déplacement', () => {
  it("n'est compté qu'au premier de matchs enchaînés", () => {
    expect(montants(ligne('a', '12:00'), ligne('b', '14:00'), ligne('c', '16:00'))).toEqual([
      50, 40, 40,
    ]);
  });
  it('est recompté au-delà de 3 h, 3 h pile restant un enchaînement', () => {
    expect(montants(ligne('a', '12:00'), ligne('b', '15:00'))).toEqual([50, 40]);
    expect(montants(ligne('a', '12:00'), ligne('b', '15:01'))).toEqual([50, 50]);
  });
  it('est recompté dans un autre gymnase, un autre jour ou sans lieu connu', () => {
    expect(montants(ligne('a', '12:00'), ligne('b', '14:00', 'Gymnase Reuilly'))).toEqual([50, 50]);
    expect(
      montants(ligne('a', '12:00'), ligne('b', '14:00', undefined, { date: '2026-11-16' })),
    ).toEqual([50, 50]);
    expect(montants(ligne('a', '12:00', ''), ligne('b', '14:00', ''))).toEqual([50, 50]);
  });
  it('ignore la casse et la ponctuation du lieu', () => {
    expect(
      montants(
        ligne('a', '12:00', 'Gymnase Léo-Lagrange'),
        ligne('b', '14:00', 'gymnase leo lagrange'),
      ),
    ).toEqual([50, 40]);
  });
  it("passe au match suivant si le premier n'est pas à déclarer, sauf s'il est déjà déclaré", () => {
    expect(
      montants(ligne('a', '12:00', undefined, { statut: 'ignore' }), ligne('b', '14:00'))[1],
    ).toBe(50);
    expect(
      montants(
        ligne('a', '12:00', undefined, { statut: 'ignore', dejaDeclare: true }),
        ligne('b', '14:00'),
      )[1],
    ).toBe(40);
  });
  it("n'est payé qu'une fois quand un match enchaîné n'est pas joué", () => {
    const non = { statut: 'nonJoue' } as const;
    expect(montants(ligne('a', '12:00', undefined, non))).toEqual([10]);
    expect(montants(ligne('a', '12:00', undefined, non), ligne('b', '14:00'))).toEqual([10, 40]);
    expect(montants(ligne('a', '12:00'), ligne('b', '14:00', undefined, non))).toEqual([50, 0]);
    expect(
      montants(ligne('a', '12:00', undefined, non), ligne('b', '14:00', undefined, non)),
    ).toEqual([10, 0]);
    expect(
      montants(ligne('a', '12:00', undefined, non), ligne('b', '16:00', undefined, non)),
    ).toEqual([10, 10]);
  });
  it('respecte un montant saisi et ne garde que les lignes à déclarer', () => {
    const r = lignesDuReleve(
      [
        ligne('b', '14:00', undefined, { montantManuel: 25 }),
        ligne('x', '13:00', undefined, { statut: 'ignore' }),
        ligne('a', '12:00'),
      ],
      TARIFS,
    );
    expect(r.map((l) => [l.id, l.montant])).toEqual([
      ['a', 50],
      ['b', 25],
    ]);
  });
});

describe('lignes du relevé', () => {
  it('indique si le match a été joué et retire ce qui ne sert qu’à l’écran', () => {
    const [joue, non] = lignesDuReleve(
      [ligne('a', '12:00'), ligne('b', '14:00', undefined, { statut: 'nonJoue' })],
      TARIFS,
    );
    expect(joue).toEqual({
      id: 'a',
      heure: '12:00',
      lieu: 'Gymnase Poliveau',
      date: '2026-11-15',
      rencontre: 'a',
      competition: 'U18M',
      joue: true,
      montant: 50,
    });
    expect(non).toMatchObject({ id: 'b', joue: false, montant: 0 });
  });
  it('ne confond pas deux lieux dont seuls les espaces diffèrent', () => {
    expect(montants(ligne('a', '12:00', 'Salle A B'), ligne('b', '13:00', 'Salle AB'))).toEqual([
      50, 50,
    ]);
    expect(
      montants(ligne('a', '12:00', ' Léo  Lagrange'), ligne('b', '13:00', 'LEO-LAGRANGE.')),
    ).toEqual([50, 40]);
  });
});
