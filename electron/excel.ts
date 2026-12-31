import { DOMParser, XMLSerializer, type Document, type Element } from '@xmldom/xmldom';
import JSZip from 'jszip';
import { total } from '../shared/montants';
import { dateFr, libellePeriode } from '../shared/periode';
import { titreSection, type ContenuReleve } from './contenu';

/*
 * Remplit le formulaire vierge du Comité 75 (assets/releve-vierge.xlsx) en ne touchant que
 * les cellules utiles du XML : logo, bordures et mise en page restent ceux de l'original.
 * Les adresses ci-dessous sont celles de ce formulaire : à revoir si le Comité le change.
 */
const FEUILLE = 'xl/worksheets/sheet1.xml';
const PREMIERE = 19;
const DERNIERE = 30;
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';

const numeroDeSerie = (iso: string) => Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000);
const fractionDeJour = (heure: string) => (Number(heure.slice(0, 2)) * 60 + Number(heure.slice(3, 5))) / 1440;

/** Décale les lignes d'une référence : « C9:F9 », « B31:H31 »… */
const decaler = (ref: string, avant: number, n: number) =>
  ref.replace(/([A-Z]+)(\d+)/g, (_, c: string, l: string) => c + (Number(l) >= avant ? Number(l) + n : l));

class Feuille {
  constructor(private readonly doc: Document) {}

  private lignes(): Element[] {
    return Array.from(this.doc.getElementsByTagNameNS(NS, 'row'));
  }

  private cellule(ref: string): Element {
    const ligne = this.lignes().find((r) => r.getAttribute('r') === ref.replace(/\D+/, ''));
    const c = ligne && Array.from(ligne.getElementsByTagNameNS(NS, 'c')).find((x) => x.getAttribute('r') === ref);
    if (!c) throw new Error(`Cellule ${ref} absente du formulaire.`);
    return c;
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

  /** Insère n lignes vides sous la ligne `modele`, dont elles reprennent le style. */
  inserer(modele: number, n: number): void {
    const avant = modele + 1;
    for (const r of this.lignes()) {
      const l = Number(r.getAttribute('r'));
      if (l < avant) continue;
      r.setAttribute('r', String(l + n));
      for (const c of Array.from(r.getElementsByTagNameNS(NS, 'c'))) c.setAttribute('r', decaler(c.getAttribute('r')!, avant, n));
    }
    for (const m of Array.from(this.doc.getElementsByTagNameNS(NS, 'mergeCell'))) {
      m.setAttribute('ref', decaler(m.getAttribute('ref')!, avant, n));
    }
    const source = this.lignes().find((r) => r.getAttribute('r') === String(modele))!;
    const suivante = source.nextSibling;
    for (let i = 0; i < n; i++) {
      const copie = source.cloneNode(true) as Element;
      copie.setAttribute('r', String(avant + i));
      for (const c of Array.from(copie.getElementsByTagNameNS(NS, 'c'))) {
        this.vider(c).setAttribute('r', c.getAttribute('r')!.replace(/\d+/, String(avant + i)));
      }
      source.parentNode!.insertBefore(copie, suivante);
    }
  }
}

export async function genererExcel(vierge: Uint8Array, contenu: ContenuReleve): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(vierge);
  const doc = new DOMParser().parseFromString(await zip.file(FEUILLE)!.async('string'), 'text/xml');
  const f = new Feuille(doc);
  const { lignes, saison } = contenu;

  const ajout = Math.max(0, lignes.length - (DERNIERE - PREMIERE + 1));
  if (ajout) f.inserer(DERNIERE, ajout);

  f.ecrire('C13', `SAISON ${saison}/${saison + 1}`);
  f.ecrire('G13', libellePeriode(contenu.periode));
  f.ecrire('D15', contenu.arbitre);
  f.ecrire('B18', titreSection(contenu.tarifs));
  lignes.forEach((m, i) => {
    const l = PREMIERE + i;
    f.ecrire(`B${l}`, m.rencontre);
    f.ecrire(`C${l}`, m.competition);
    f.ecrire(`D${l}`, numeroDeSerie(m.date));
    f.ecrire(`E${l}`, fractionDeJour(m.heure));
    f.ecrire(`F${l}`, m.lieu);
    f.ecrire(`G${l}`, m.montant);
  });
  f.formule(`G${39 + ajout}`, `SUM(G${PREMIERE}:G${DERNIERE + ajout})`, total(lignes));
  f.ecrire(`H${42 + ajout}`, dateFr(contenu.date));

  zip.file(FEUILLE, new XMLSerializer().serializeToString(doc));
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
