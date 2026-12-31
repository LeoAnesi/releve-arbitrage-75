import type { Arbitre, Match, Periode } from '../shared/types';

/** Contenu brut d'une fiche, extrait dans la page par SCRIPT_FICHES. */
export interface FicheBrute {
  section: 'futures' | 'passées' | null;
  id: string | null;
  fonction: string;
  quand: string;
  competition: string;
  equipes: string[];
}

/**
 * Exécuté dans la page « Mon compte ». Chaque fiche est rattachée au dernier titre
 * « Désignations futures / passées » rencontré avant elle.
 * L'identifiant du match vient du lien de la calculette : son adresse est lue, jamais ouverte.
 */
export const SCRIPT_FICHES = `(() => {
  const texte = (e) => (e ? e.innerText : "").replace(/\\s+/g, " ").trim();
  const fiches = [];
  let section = null;
  const parcours = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = parcours.nextNode(); n; n = parcours.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) {
      const t = /^\\s*Désignations (futures|passées)/i.exec(n.textContent);
      if (t) section = t[1].toLowerCase();
      continue;
    }
    if (!n.classList.contains("package")) continue;
    const lien = [...n.querySelectorAll("a[href]")]
      .map((a) => { try { return new URL(a.href); } catch { return null; } })
      .find((u) => u && u.searchParams.get("page") === "frais_new");
    fiches.push({
      section,
      id: lien ? lien.searchParams.get("id") : null,
      fonction: texte(n.querySelector("h2")),
      quand: texte(n.querySelector(".match")),
      competition: texte(n.querySelector("li.champ")),
      equipes: [...n.querySelectorAll("li.eq > div")].map(texte).filter((t) => t && t !== "-"),
    });
  }
  return fiches;
})()`;

const SITE_CHANGE =
  "La page « Mon compte » d'IHand n'a pas le format attendu : le site a peut-être changé.";

/**
 * Matchs arbitrés de la période. Écarte les autres fonctions (OTM…), la section des désignations
 * futures et, par sécurité, tout match dont le coup d'envoi n'a pas encore eu lieu.
 * `maintenant` : « AAAA-MM-JJ HH:MM ».
 */
export function matchsArbitres(
  fiches: FicheBrute[],
  periode: Periode,
  maintenant: string,
): Omit<Match, 'lieu'>[] {
  if (fiches.some((f) => !f.section)) throw new Error(SITE_CHANGE);

  return fiches
    .filter((f) => f.section === 'passées' && /^fonction arbitre$/i.test(f.fonction))
    .map((f) => {
      const quand = /(\d{2})\/(\d{2})\/(\d{4})\s+(\d{1,2}):(\d{2})/.exec(f.quand);
      if (!quand || f.equipes.length !== 2) throw new Error(SITE_CHANGE);
      const [, j, m, a, h, min] = quand;
      const date = `${a}-${m}-${j}`;
      const heure = `${h.padStart(2, '0')}:${min}`;
      const rencontre = f.equipes.join(' - ');
      const id = f.id && /^\d+$/.test(f.id) ? f.id : `${date} ${heure} ${rencontre}`;

      return { id, rencontre, competition: f.competition, date, heure };
    })
    .filter(
      (m) =>
        m.date >= periode.debut && m.date <= periode.fin && `${m.date} ${m.heure}` <= maintenant,
    )
    .sort((a, b) => `${a.date} ${a.heure}`.localeCompare(`${b.date} ${b.heure}`));
}

/** Nombre annoncé à côté de « Désignations passées » ; null si le titre est absent. */
export function nombrePassees(texte: string): number | null {
  const n = /Désignations passées\s+(\d+)/i.exec(texte)?.[1];

  return n === undefined ? null : Number(n);
}

/** Bandeau : « Connecté: Prenom NOM [123] -CLUB ». Renvoie null hors connexion. */
export function lireArbitre(texte: string): Arbitre | null {
  const m = /Connecté\s*:\s*(.+?)\s*\[(\d+)\]\s*-?\s*([^\n]*)/.exec(texte);
  if (!m) return null;
  const mots = m[1].split(/\s+/);
  // Le nom de famille est la partie en capitales ; le prénom, le reste.
  const estNom = (x: string) => x.length > 1 && x === x.toLocaleUpperCase('fr');
  const nom = [...mots.filter(estNom), ...mots.filter((x) => !estNom(x))]
    .join(' ')
    .toLocaleUpperCase('fr');

  return { nom, compte: m[2], club: m[3].trim() };
}

/** Page d'information d'un match : « Salle : GYMNASE POLIVEAU ». */
export function lireSalle(texte: string): string {
  return /^[^\S\n]*Salle[^\S\n]*:[^\S\n]*(.*)$/m.exec(texte)?.[1].trim() ?? '';
}

const DEJA_QUALIFIE = /^(gymnase|stade|halle|salle|palais|complexe|centre|cosec|espace)\b/i;

/** « VIGNOLES » → « Gymnase Vignoles » */
export function nommerLieu(salle: string): string {
  const joli = salle
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('fr')
    .replace(
      /(^|[\s\-'])(\p{L})/gu,
      (_, avant: string, l: string) => avant + l.toLocaleUpperCase('fr'),
    )
    .replace(/ (De|Du|Des|La|Le|Les|Et)(?= )/g, (m) => m.toLowerCase());

  return !joli || DEJA_QUALIFIE.test(joli) ? joli : `Gymnase ${joli}`;
}
