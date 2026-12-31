import { describe, expect, it } from 'vitest';
import {
  lireArbitre,
  lireSalle,
  matchsArbitres,
  nombrePassees,
  nommerLieu,
  type FicheBrute,
} from '../electron/ihand-pages';
import { calculerMontants, lignesDuReleve } from '../shared/montants';
import { libellePeriode, periodePour, saisonDe } from '../shared/periode';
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

describe('fiches IHand', () => {
  const fiche = (plus: Partial<FicheBrute> = {}): FicheBrute => ({
    section: 'passées',
    id: '1',
    fonction: 'Fonction arbitre',
    quand: 'Dimanche 15/11/2026 12:00',
    competition: 'U18M',
    equipes: ['A', 'B'],
    ...plus,
  });
  const lire = (f: FicheBrute[], maintenant = '2026-12-31 10:00') =>
    matchsArbitres(f, { debut: '2026-09-01', fin: '2026-12-31' }, maintenant).map((m) => m.id);

  it('écarte OTM, désignations futures et matchs hors période', () => {
    expect(
      lire([
        fiche(),
        fiche({ id: '2', fonction: 'Fonction OTM' }),
        fiche({ id: '3', section: 'futures' }),
        fiche({ id: '4', quand: 'Lundi 31/08/2026 12:00' }),
      ]),
    ).toEqual(['1']);
  });
  it("écarte un match dont le coup d'envoi n'a pas eu lieu", () => {
    expect(lire([fiche()], '2026-11-15 11:59')).toEqual([]);
    expect(lire([fiche()], '2026-11-15 12:00')).toEqual(['1']);
  });
  it('refuse un format inconnu plutôt que de perdre un match', () => {
    expect(() => lire([fiche({ section: null })])).toThrow(/changé/);
    expect(() => lire([fiche({ equipes: ['A'] })])).toThrow(/changé/);
  });
  it('lit le bandeau, le nombre de matchs et la salle', () => {
    expect(lireArbitre('x\nConnecté: Alix DE MODELE [1234567] -CLUB FICTIF\ny')).toEqual({
      nom: 'DE MODELE ALIX',
      compte: '1234567',
      club: 'CLUB FICTIF',
    });
    expect(lireArbitre('Identifiant: Mot de passe:')).toBeNull();
    expect(nombrePassees('Désignations futures\n2\nDésignations passées\n10')).toBe(10);
    expect(nombrePassees('Accueil')).toBeNull();
    expect(lireSalle('Match : A-B\n\nSalle : LEO-LAGRANGE\n\n75012')).toBe('LEO-LAGRANGE');
    expect(lireSalle('Salle : \n\n75012 PARIS')).toBe('');
  });
  it('nomme les lieux', () => {
    expect(
      ['VIGNOLES', 'GYMNASE POLIVEAU', 'STADE PIERRE DE COUBERTIN', 'LEO-LAGRANGE', ''].map(
        nommerLieu,
      ),
    ).toEqual([
      'Gymnase Vignoles',
      'Gymnase Poliveau',
      'Stade Pierre de Coubertin',
      'Gymnase Leo-Lagrange',
      '',
    ]);
  });
});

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
