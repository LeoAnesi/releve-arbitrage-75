import type { LigneReleve, Periode, Tarifs } from '../shared/types';

/** Tout ce qui figure dans le document, commun à l'Excel et au PDF. */
export interface ContenuReleve {
  lignes: LigneReleve[];
  arbitre: string;
  periode: Periode;
  saison: number;
  tarifs: Tarifs;
  /** AAAA-MM-JJ, à côté de la signature */
  date: string;
}

export const titreJoues = ({ indemnite, deplacement }: Tarifs) =>
  `ARBITRE SENIOR - Indemnité d'arbitrage ${nombre(indemnite)}€ + indemnité déplacement ${nombre(deplacement)}€`;

export const titreNonJoues = ({ nonJoue }: Tarifs) =>
  `RENCONTRES NON JOUÉES TOUTES CATÉGORIES - Indemnité ${nombre(nonJoue)}€`;

const nombre = (n: number) => String(n).replace('.', ',');
