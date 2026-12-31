import { describe, expect, it } from 'vitest';

import {
  type FicheBrute,
  lireArbitre,
  lireSalle,
  matchsArbitres,
  nombrePassees,
  nommerLieu,
} from '../electron/ihand-pages';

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
  it('s’arrête à la fin de la période', () => {
    const apres = fiche({ id: '2', quand: 'Vendredi 01/01/2027 12:00' });
    expect(lire([fiche(), apres], '2027-02-01 10:00')).toEqual(['1']);
  });
  it('n’accepte que la fonction exacte et un identifiant numérique', () => {
    const autres = ['Fonction arbitre remplaçant', 'Autre fonction arbitre'];
    expect(lire(autres.map((fonction) => fiche({ fonction })))).toEqual([]);
    expect(lire([fiche({ id: '1234' }), fiche({ id: '12x' })])).toEqual([
      '1234',
      '2026-11-15 12:00 A - B',
    ]);
  });
  it('refuse la page dès qu’une fiche n’a pas de section', () => {
    expect(() => lire([fiche(), fiche({ section: null })])).toThrow(/changé/);
  });
  it('supporte les variantes d’espacement du bandeau et de la salle', () => {
    expect(lireArbitre('Connecté :  Alix  R MODELE[12]CLUB  ')).toEqual({
      nom: 'MODELE ALIX R',
      compte: '12',
      club: 'CLUB',
    });
    expect(lireSalle('Accueil')).toBe('');
    expect(lireSalle('  Salle  :POLIVEAU  ')).toBe('POLIVEAU');
    expect(lireSalle('Autre Salle : REUILLY')).toBe('');
    expect(nommerLieu('  LEO   LAGRANGE ')).toBe('Gymnase Leo Lagrange');
    expect(nommerLieu('PETIT STADE')).toBe('Gymnase Petit Stade');
  });
  it('refuse une date illisible', () => {
    expect(() => lire([fiche({ quand: 'Date à définir' })])).toThrow(/changé/);
  });
  it('trie les matchs, complète l’heure et se passe de l’identifiant s’il manque', () => {
    const matchs = matchsArbitres(
      [
        fiche({ id: null, quand: 'Dimanche 15/11/2026 9:30' }),
        fiche({ id: 'x1', quand: 'Samedi 14/11/2026 18:00', equipes: ['C', 'D'] }),
        fiche({ id: '7', quand: 'Dimanche 15/11/2026 08:00' }),
      ],
      { debut: '2026-11-14', fin: '2026-11-15' },
      '2026-12-31 10:00',
    );
    expect(matchs.map((m) => m.id)).toEqual([
      '2026-11-14 18:00 C - D',
      '7',
      '2026-11-15 09:30 A - B',
    ]);
    expect(matchs[2]).toMatchObject({ date: '2026-11-15', heure: '09:30', rencontre: 'A - B' });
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
