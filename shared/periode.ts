import type { Periode } from './types';

const MOIS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

const deux = (n: number) => String(n).padStart(2, '0');

export const versIso = (d: Date) =>
  `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
export const versHeure = (d: Date) => `${deux(d.getHours())}:${deux(d.getMinutes())}`;
export const dateFr = (iso: string) => iso.split('-').reverse().join('/');

/** Année de début de saison : la saison bascule au 1er juillet. */
export const saisonDe = (d: Date) => (d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1);

export type Raccourci = 'mois' | 'moisDernier' | 'saison';

/** Périodes toutes prêtes. Aucune ne dépasse aujourd'hui. */
export function periodePour(raccourci: Raccourci, maintenant: Date, saison: number): Periode {
  const a = maintenant.getFullYear();
  const m = maintenant.getMonth();
  switch (raccourci) {
    case 'mois':
      return { debut: versIso(new Date(a, m, 1)), fin: versIso(maintenant) };
    case 'moisDernier':
      return { debut: versIso(new Date(a, m - 1, 1)), fin: versIso(new Date(a, m, 0)) };
    case 'saison': {
      const debut = `${saison}-09-01`;
      const dernier = `${saison + 1}-06-30`;
      const jour = versIso(maintenant);

      return { debut, fin: jour < debut ? debut : jour > dernier ? dernier : jour };
    }
  }
}

export function libellePeriode({ debut, fin }: Periode): string {
  const [ad, md] = debut.split('-').map(Number) as [number, number];
  const [af, mf] = fin.split('-').map(Number) as [number, number];
  const premier = MOIS[md - 1].charAt(0).toUpperCase() + MOIS[md - 1].slice(1);
  if (ad === af && md === mf) return `${premier} ${ad}`;

  return ad === af
    ? `${premier} à ${MOIS[mf - 1]} ${ad}`
    : `${premier} ${ad} à ${MOIS[mf - 1]} ${af}`;
}
