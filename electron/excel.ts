import { type Document, DOMParser, type Element, XMLSerializer } from '@xmldom/xmldom';
import JSZip from 'jszip';

import { exiger } from '../shared/exiger';
import { total } from '../shared/montants';
import { dateFr, libellePeriode } from '../shared/periode';
import type { LigneReleve } from '../shared/types';
import { type ContenuReleve, titreJoues, titreNonJoues } from './contenu';

/*
 * Remplit le formulaire vierge du Comité 75 (assets/releve-vierge.xlsx) en ne touchant que
 * les cellules utiles du XML : logo, bordures et mise en page restent ceux de l'original.
 * Les adresses ci-dessous sont celles de ce formulaire : à revoir si le Comité le change.
 */
const FEUILLE = 'xl/worksheets/sheet1.xml';
/** Ligne de titre de chaque section, et nombre de lignes vierges dessous. */
const JOUES = { titre: 18, lignes: 12 };
const NON_JOUES = { titre: 31, lignes: 2 };
const SUIVIS = { titre: 34, lignes: 4 };
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';

const numeroDeSerie = (iso: string) =>
  Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000);
const fractionDeJour = (heure: string) =>
  (Number(heure.slice(0, 2)) * 60 + Number(heure.slice(3, 5))) / 1440;

/** Décale les lignes d'une référence : « C9:F9 », « B31:H31 »… */
const decaler = (ref: string, avant: number, n: number) =>
  ref.replace(
    /([A-Z]+)(\d+)/g,
    (_, c: string, l: string) => c + (Number(l) >= avant ? Number(l) + n : l),
  );

const attribut = (e: Element, nom: string) =>
  exiger(e.getAttribute(nom), `Attribut « ${nom} » absent du formulaire.`);

/** Première ligne d'une référence : « B31:H31 » → 31. */
const ligneDe = (ref: string) => Number(ref.split(':')[0].replace(/\D+/, ''));

class Feuille {
  constructor(private readonly doc: Document) {}

  private lignes(): Element[] {
    return Array.from(this.doc.getElementsByTagNameNS(NS, 'row'));
  }

  private ligne(numero: number): Element {
    const ligne = this.lignes().find((r) => r.getAttribute('r') === String(numero));

    return exiger(ligne, `Ligne ${numero} absente du formulaire.`);
  }

  private cellule(ref: string): Element {
    const cellules = Array.from(this.ligne(ligneDe(ref)).getElementsByTagNameNS(NS, 'c'));

    return exiger(
      cellules.find((c) => c.getAttribute('r') === ref),
      `Cellule ${ref} absente du formulaire.`,
    );
  }

  private element(nom: string, texte: string): Element {
    const e = this.doc.createElementNS(NS, nom);
    e.appendChild(this.doc.createTextNode(texte));

    return e;
  }

  /** Remplace le contenu en gardant le style de la cellule. */
  ecrire(ref: string, valeur: string | number): void {
    const c = this.vider(this.cellule(ref));
    if (typeof valeur === 'number') {
      c.appendChild(this.element('v', String(valeur)));

      return;
    }
    c.setAttribute('t', 'inlineStr');
    const is = this.doc.createElementNS(NS, 'is');
    is.appendChild(this.element('t', valeur));
    c.appendChild(is);
  }

  formule(ref: string, formule: string, resultat: number): void {
    const c = this.vider(this.cellule(ref));
    c.appendChild(this.element('f', formule));
    c.appendChild(this.element('v', String(resultat)));
  }

  private vider(c: Element): Element {
    while (c.firstChild) c.removeChild(c.firstChild);
    c.removeAttribute('t');

    return c;
  }

  /** Insère sous la ligne `apres` n lignes vides qui reprennent le style de la ligne `modele`. */
  inserer(apres: number, n: number, modele: number): void {
    const source = this.ligne(modele);
    const precedente = this.ligne(apres);
    this.decalerApres(apres, n);
    const suivante = precedente.nextSibling;
    for (let i = 1; i <= n; i++) {
      const copie = source.cloneNode(true) as Element;
      copie.setAttribute('r', String(apres + i));
      for (const c of Array.from(copie.getElementsByTagNameNS(NS, 'c'))) {
        this.vider(c).setAttribute('r', attribut(c, 'r').replace(/\d+/, String(apres + i)));
      }
      this.donnees().insertBefore(copie, suivante);
    }
  }

  /** Supprime n lignes à partir de `premiere`, avec leurs fusions, et remonte la suite. */
  supprimer(premiere: number, n: number): void {
    const supprimee = (l: number) => l >= premiere && l < premiere + n;
    for (const r of this.lignes()) {
      if (supprimee(Number(attribut(r, 'r')))) this.donnees().removeChild(r);
    }
    const fusions = this.doc.getElementsByTagNameNS(NS, 'mergeCells')[0];
    // Toutes les fusions du tableau tiennent sur une seule ligne.
    for (const m of this.fusions()) {
      if (supprimee(ligneDe(attribut(m, 'ref')))) fusions.removeChild(m);
    }
    fusions.setAttribute('count', String(this.fusions().length));
    this.decalerApres(premiere + n - 1, -n);
  }

  /** L'élément qui contient toutes les lignes. */
  private donnees(): Element {
    return this.doc.getElementsByTagNameNS(NS, 'sheetData')[0];
  }

  private fusions(): Element[] {
    return Array.from(this.doc.getElementsByTagNameNS(NS, 'mergeCell'));
  }

  /** Décale de n toutes les lignes situées sous `ligne`. */
  private decalerApres(ligne: number, n: number): void {
    for (const r of this.lignes()) {
      const l = Number(r.getAttribute('r'));
      if (l <= ligne) continue;
      r.setAttribute('r', String(l + n));
      for (const c of Array.from(r.getElementsByTagNameNS(NS, 'c'))) {
        c.setAttribute('r', decaler(attribut(c, 'r'), ligne + 1, n));
      }
    }
    for (const m of this.fusions()) {
      m.setAttribute('ref', decaler(attribut(m, 'ref'), ligne + 1, n));
    }
  }
}

export async function genererExcel(
  vierge: Uint8Array,
  contenu: ContenuReleve,
): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(vierge);
  const feuille = exiger(zip.file(FEUILLE), 'Feuille absente du formulaire.');
  const doc = new DOMParser().parseFromString(await feuille.async('string'), 'text/xml');
  const f = new Feuille(doc);
  const { lignes, saison, tarifs } = contenu;
  const joues = lignes.filter((l) => l.joue);
  const nonJoues = lignes.filter((l) => !l.joue);

  // Seules les lignes utiles restent. De bas en haut : les adresses du formulaire restent valables.
  f.supprimer(SUIVIS.titre, SUIVIS.lignes + 1);
  f.supprimer(NON_JOUES.titre + 1, NON_JOUES.lignes);
  if (nonJoues.length) f.inserer(NON_JOUES.titre, nonJoues.length, JOUES.titre + 1);
  else f.supprimer(NON_JOUES.titre, 1);
  const enTrop = JOUES.lignes - joues.length;
  if (enTrop < 0) f.inserer(JOUES.titre + JOUES.lignes, -enTrop, JOUES.titre + 1);
  else if (!joues.length) f.supprimer(JOUES.titre, JOUES.lignes + 1);
  else if (enTrop) f.supprimer(JOUES.titre + joues.length + 1, enTrop);

  f.ecrire('C13', `SAISON ${saison}/${saison + 1}`);
  f.ecrire('G13', libellePeriode(contenu.periode));
  f.ecrire('D15', contenu.arbitre);
  let ligne = JOUES.titre;
  const ecrireSection = (titre: string, matchs: LigneReleve[]) => {
    if (!matchs.length) return;
    f.ecrire(`B${ligne++}`, titre);
    for (const m of matchs) {
      f.ecrire(`B${ligne}`, m.rencontre);
      f.ecrire(`C${ligne}`, m.competition);
      f.ecrire(`D${ligne}`, numeroDeSerie(m.date));
      f.ecrire(`E${ligne}`, fractionDeJour(m.heure));
      f.ecrire(`F${ligne}`, m.lieu);
      f.ecrire(`G${ligne}`, m.montant);
      ligne++;
    }
  };
  ecrireSection(titreJoues(tarifs), joues);
  ecrireSection(titreNonJoues(tarifs), nonJoues);
  // `ligne` est maintenant celle du total. Le titre entre les deux sections est vide en colonne G.
  f.formule(`G${ligne}`, `SUM(G${JOUES.titre + 1}:G${ligne - 1})`, total(lignes));
  f.ecrire(`H${ligne + 3}`, dateFr(contenu.date));

  zip.file(FEUILLE, new XMLSerializer().serializeToString(doc));

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
