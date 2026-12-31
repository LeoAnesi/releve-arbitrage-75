import type { LigneReleve, Periode, Reglages } from '../shared/types';

/* Contrôle de ce que l'interface envoie au processus principal, qui n'a pas à lui faire confiance. */

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HEURE = /^\d{2}:\d{2}$/;
const IMAGE_PNG = /^data:image\/png;base64,[\w+/=]{1,4000000}$/;

const estMontant = (n: number) => Number.isFinite(n) && n >= 0;

export function verifierPeriode({ debut, fin }: Periode): void {
  if (!DATE.test(debut) || !DATE.test(fin) || debut > fin) {
    throw new Error("La période choisie n'est pas valide.");
  }
}

export function verifierLignes(lignes: LigneReleve[]): void {
  if (!lignes.length) throw new Error('Choisis au moins un match à déclarer.');
  for (const l of lignes) {
    if (!DATE.test(l.date) || !HEURE.test(l.heure) || !estMontant(l.montant)) {
      throw new Error(`Date, heure ou montant invalide pour « ${l.rencontre} ».`);
    }
  }
}

/** Renvoie une copie limitée aux champs connus : rien d'autre ne doit être enregistré. */
export function verifierReglages({ tarifs, saison }: Reglages): Reglages {
  const { indemnite, deplacement, nonJoue } = tarifs;
  if (![indemnite, deplacement, nonJoue].every(estMontant)) {
    throw new Error('Les tarifs doivent être des montants positifs.');
  }
  if (saison !== null && !(Number.isInteger(saison) && saison >= 2000 && saison <= 2100)) {
    throw new Error("La saison n'est pas valide.");
  }

  return { tarifs: { indemnite, deplacement, nonJoue }, saison };
}

export function verifierSignature(image: string | null): void {
  if (image !== null && !IMAGE_PNG.test(image)) {
    throw new Error("Cette image de signature n'est pas utilisable.");
  }
}

/** Nom proposé pour le PDF : l'arbitre, puis le mois ou la période. */
export function nomDuFichier(arbitre: string, { debut, fin }: Periode): string {
  const mois = debut.slice(0, 7);
  const suffixe = mois === fin.slice(0, 7) ? mois : `${debut}_${fin}`;

  return `Releve_frais_arbitrage_${arbitre.replace(/[^\p{L}\d]+/gu, '_')}_${suffixe}.pdf`;
}
