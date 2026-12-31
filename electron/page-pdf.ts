import { total } from '../shared/montants';
import { dateFr, libellePeriode } from '../shared/periode';
import type { LigneReleve } from '../shared/types';
import { type ContenuReleve, titreJoues, titreNonJoues } from './contenu';

const echapper = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const euros = (n: number) => `${n.toFixed(2).replace('.', ',')} €`;

/** Une section du tableau ; rien du tout si elle n'a aucun match. */
function section(classe: string, titre: string, lignes: LigneReleve[]): string {
  const e = echapper;
  if (!lignes.length) return '';

  return `<tr class="${classe}"><th colspan="7">${e(titre)}</th></tr>${lignes
    .map(
      (
        m,
      ) => `<tr><td>${e(m.rencontre)}</td><td>${e(m.competition)}</td><td class="d">${dateFr(m.date)}</td><td class="d">${e(m.heure)}</td>
<td class="c">${e(m.lieu)}</td><td class="d">${euros(m.montant)}</td><td></td></tr>`,
    )
    .join('')}`;
}

/** Le relevé en HTML A4, fidèle au formulaire du Comité 75. Sert à l'aperçu et au PDF. */
export function pageReleve(c: ContenuReleve, logo: string, signature: string | null): string {
  const e = echapper;

  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Relevé de frais d'arbitrage</title><style>
@page { size: A4; margin: 10mm 9mm; }
* { box-sizing: border-box; }
html { background: #fff; }
body { margin: 0 auto; width: 192mm; font: 7.6pt/1.2 Arial, "Liberation Sans", sans-serif; color: #000; -webkit-print-color-adjust: exact; }
.logo { display: block; height: 27mm; margin: 0 auto; }
.ligue { width: 96mm; margin: 0 auto; padding-bottom: 1mm; text-align: center; font-weight: bold; font-size: 6.5pt; border-bottom: .3mm solid #000080; }
h1 { font-size: 13pt; text-align: center; margin: 4mm 0; }
.entete { display: flex; align-items: center; gap: 4mm; margin-left: 40mm; }
.saison { flex: 1; background: #008000; color: #fff; font-weight: bold; font-size: 11pt; text-decoration: underline; padding: 1mm; }
.mois { font-size: 12pt; font-weight: bold; }
.periode { font-weight: bold; }
.arbitre { display: flex; justify-content: center; gap: 20mm; border: .3mm solid #000080; font-size: 13pt; font-weight: bold; padding: 1mm; margin: 4mm 0 5mm; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; }
td, th { border: .25mm solid #000080; padding: .7mm; height: 4.9mm; font-weight: normal; overflow-wrap: anywhere; }
tr { break-inside: avoid; }
.d { text-align: right; } .c { text-align: center; }
.senior th { background: #ccccff; font-weight: bold; } .nonjoues th { background: #c0c0c0; font-weight: bold; }
.fin { break-inside: avoid; }
.total { display: flex; justify-content: flex-end; font-weight: bold; }
.total div { border: .25mm solid #000080; border-top: 0; padding: 1mm; }
.reserve { text-align: right; font-size: 5.5pt; font-style: italic; margin: .5mm 0 3mm; }
.cadre { display: flex; margin-left: 57mm; height: 10mm; border: .3mm solid #000080; position: relative; }
.cadre > div { padding: .8mm; } .cadre .date { margin-left: auto; width: 34mm; border-left: .3mm solid #000080; }
.signature { position: absolute; left: 20mm; top: .5mm; height: 8.4mm; max-width: 60mm; object-fit: contain; object-position: left top; }
.notes { margin-top: 9mm; } .notes p { margin: 0 0 1mm; }
.banque { display: flex; gap: 90mm; margin: 5mm 5mm 9mm; }
.asso { font: 5.5pt "Times New Roman", serif; border-bottom: .3mm solid #000080; padding-bottom: .5mm; }
</style></head><body>
<img class="logo" src="${logo}" alt="Comité 75 Handball">
<div class="ligue">F.F.Handball- LIGUE Ile de France</div>
<h1>RELEVÉ DE FRAIS D'ARBITRAGE</h1>
<div class="entete"><div class="saison">SAISON ${c.saison}/${c.saison + 1}</div><div class="mois">Mois de :</div><div class="periode">${e(libellePeriode(c.periode))}</div></div>
<div class="arbitre"><span>Arbitre :</span><span>${e(c.arbitre)}</span></div>
<table><colgroup><col style="width:29%"><col style="width:28%"><col style="width:9.5%"><col style="width:6.5%"><col style="width:13%"><col style="width:7.5%"><col style="width:6.5%"></colgroup>
<tr><th>RENCONTRE ARBITRÉE</th><th>COMPÉTITION</th><th>DATE</th><th>HEURE</th><th>LIEU</th><th style="font-size:6.5pt">MONTANT</th><th style="font-size:5.5pt">ACCORD CDA</th></tr>
${section(
  'senior',
  titreJoues(c.tarifs),
  c.lignes.filter((l) => l.joue),
)}
${section(
  'nonjoues',
  titreNonJoues(c.tarifs),
  c.lignes.filter((l) => !l.joue),
)}
</table>
<div class="fin">
<div class="total"><div style="width:19.5%;text-align:center">TOTAL Á PAYER</div><div style="width:14%;text-align:right;border-left:0">${euros(total(c.lignes))}</div></div>
<div class="reserve">Case réservée au Comité</div>
<div class="cadre"><div>Signature :</div>${signature ? `<img class="signature" src="${signature}" alt="Signature">` : ''}<div class="date">Date : ${dateFr(c.date)}</div></div>
<div class="notes"><p>Le montant total de vos arbitrages sera payé par virement bancaire le 10 du mois suivant les arbitrages</p>
<p><b>Merci de fournir un RIB au Comité et de signaler toute modification de vos coordonnées bancaires.</b></p>
<div class="banque"><span>Banque :</span><span>Virement &nbsp;&nbsp; du :</span></div>
<div class="asso">Association déclarée sous le numéro 69/240 (loi de 1901) SIRET 314.975.509.00014 - URSSAF 7577291843292.001.011</div>
<p style="margin-top:1mm">36, rue Emeriau - BL 5 - Boite 37 - 75015 PARIS - Tél: 01.45.78.87.81 - 07 49 10 11 87 cdph75@gmail.com</p></div>
</div></body></html>`;
}
