import { exiger } from './exiger';
import type { LigneRecap, LigneReleve, Match, Statut, Tarifs } from './types';

/** Écart maximal entre deux coups d'envoi pour parler de matchs qui s'enchaînent. */
export const ECART_MAX_MINUTES = 180;

const minutes = (heure: string) => Number(heure.slice(0, 2)) * 60 + Number(heure.slice(3, 5));
const cle = (lieu: string) =>
  lieu
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/gi, ' ')
    .trim()
    .toLowerCase();

function senchainent(a: Match, b: Match): boolean {
  return (
    a.date === b.date &&
    cle(a.lieu) !== '' &&
    cle(a.lieu) === cle(b.lieu) &&
    minutes(b.heure) - minutes(a.heure) <= ECART_MAX_MINUTES
  );
}

const chrono = (a: Match, b: Match) => `${a.date} ${a.heure}`.localeCompare(`${b.date} ${b.heure}`);

function montantCalcule(statut: Statut, enchaine: boolean, tarifs: Tarifs): number {
  if (statut === 'nonJoue') return enchaine ? 0 : tarifs.nonJoue;

  return tarifs.indemnite + (enchaine ? 0 : tarifs.deplacement);
}

/**
 * Montant de chaque ligne, par identifiant. Le déplacement n'est dû qu'au premier de plusieurs
 * matchs enchaînés. Les 10 € d'un match non joué sont ce déplacement : ils suivent la même règle.
 * Un match ignoré ne compte pas dans l'enchaînement, sauf s'il a déjà été déclaré : son
 * déplacement a alors été payé.
 */
export function calculerMontants(lignes: LigneRecap[], tarifs: Tarifs): Map<string, number> {
  const montants = new Map<string, number>();
  let precedent: LigneRecap | null = null;
  for (const l of [...lignes].sort(chrono)) {
    const enchaine = precedent !== null && senchainent(precedent, l);
    const calcule = montantCalcule(l.statut, enchaine, tarifs);
    montants.set(l.id, l.montantManuel ?? calcule);
    if (l.statut !== 'ignore' || l.dejaDeclare) precedent = l;
  }

  return montants;
}

/** Les lignes à déclarer, avec leur montant, dans l'ordre chronologique. */
export function lignesDuReleve(lignes: LigneRecap[], tarifs: Tarifs): LigneReleve[] {
  const montants = calculerMontants(lignes, tarifs);

  return lignes
    .filter((l) => l.statut !== 'ignore')
    .sort(chrono)
    .map(({ statut, dejaDeclare: _d, montantManuel: _m, ...match }) => ({
      ...match,
      joue: statut === 'joue',
      montant: exiger(montants.get(match.id), 'Montant introuvable.'),
    }));
}

export const total = (lignes: { montant: number }[]) => lignes.reduce((s, l) => s + l.montant, 0);
