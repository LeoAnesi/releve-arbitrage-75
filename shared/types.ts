export interface Periode {
  /** AAAA-MM-JJ, comme `fin` */
  debut: string;
  fin: string;
}

export interface Tarifs {
  indemnite: number;
  deplacement: number;
  /** Indemnité d'un match non joué. */
  nonJoue: number;
}

export interface Reglages {
  tarifs: Tarifs;
  /** Année de début de saison ; null = déduite de la date du jour. */
  saison: number | null;
}

export const REGLAGES_PAR_DEFAUT: Reglages = {
  tarifs: { indemnite: 40, deplacement: 10, nonJoue: 10 },
  saison: null,
};

export interface Arbitre {
  /** Forme du relevé : NOM PRENOM */
  nom: string;
  club: string;
  /** Numéro affiché par IHand : sépare les données de chaque compte. */
  compte: string;
}

/** Un match arbitré, lu sur IHand. */
export interface Match {
  id: string;
  rencontre: string;
  competition: string;
  date: string;
  /** HH:MM */
  heure: string;
  lieu: string;
}

/** Choisi à la main : IHand ne signale pas les matchs non joués. « ignore » = ne pas déclarer. */
export type Statut = 'joue' | 'nonJoue' | 'ignore';

export interface LigneRecap extends Match {
  statut: Statut;
  dejaDeclare: boolean;
  /** Montant saisi à la main ; null = calculé. */
  montantManuel: number | null;
}

export interface LigneReleve extends Match {
  joue: boolean;
  montant: number;
}

export interface DemandeReleve {
  lignes: LigneReleve[];
  periode: Periode;
}

export interface ReleveEnregistre {
  id: string;
  creeLe: string;
  periode: Periode;
  total: number;
  matchs: string[];
  pdf: string;
}

export interface Etat {
  identifiant: string | null;
  chiffrementDisponible: boolean;
  reglages: Reglages;
}

/** Ce que l'interface peut demander au processus principal. */
export interface Api {
  etat(): Promise<Etat>;
  connecter(d: { identifiant: string; motDePasse: string; memoriser: boolean }): Promise<Arbitre>;
  /** Réutilise la session ou les identifiants mémorisés ; null si une saisie est nécessaire. */
  reprendre(): Promise<Arbitre | null>;
  deconnecter(): Promise<void>;
  matchs(p: Periode): Promise<LigneRecap[]>;
  enregistrerReglages(r: Reglages): Promise<void>;
  signature(): Promise<string | null>;
  definirSignature(image: string | null): Promise<void>;
  /** Le HTML exact qui sera converti en PDF. */
  apercu(d: DemandeReleve): Promise<string>;
  /** Enregistre le PDF et l'Excel ; null si l'utilisateur annule. */
  enregistrer(d: DemandeReleve & { signer: boolean }): Promise<string | null>;
  releves(): Promise<ReleveEnregistre[]>;
  annulerReleve(id: string): Promise<void>;
  ouvrir(id: string): Promise<void>;
}
