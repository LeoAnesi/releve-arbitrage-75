import JSZip from 'jszip';
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { genererExcel } from '../electron/excel';
import { pageReleve } from '../electron/page-pdf';
import type { ContenuReleve } from '../electron/contenu';

const contenu = (n: number, non = 0): ContenuReleve => ({
  arbitre: 'MODELE ALIX',
  periode: { debut: '2026-09-01', fin: '2026-12-31' },
  saison: 2026,
  tarifs: { indemnite: 40, deplacement: 10, nonJoue: 10 },
  date: '2026-12-31',
  lignes: Array.from({ length: n + non }, (_, i) => ({
    id: String(i),
    rencontre: `EQUIPE ${i + 1} & <CO> - VISITEUR`,
    competition: '+16 ANS MASCULINS',
    date: '2026-11-15',
    heure: '18:30',
    lieu: 'Gymnase Poliveau',
    joue: i < n,
    montant: i < n ? 50 : 10,
  })),
});
const vierge = readFileSync('assets/releve-vierge.xlsx');

async function feuille(n: number, non = 0) {
  const x = await genererExcel(vierge, contenu(n, non));
  if (process.env['SORTIE']) writeFileSync(`${process.env['SORTIE']}/releve-${n}-${non}.xlsx`, x);
  return (await JSZip.loadAsync(x)).file('xl/worksheets/sheet1.xml')!.async('string');
}

describe('Excel', () => {
  it('remplit le formulaire', async () => {
    const xml = await feuille(6);
    for (const t of [
      'SAISON 2026/2027',
      'Septembre à décembre 2026',
      'MODELE ALIX',
      'EQUIPE 6 &amp; &lt;CO',
      '31/12/2026',
    ])
      expect(xml).toContain(t);
    expect(xml).toMatch(/<c r="D19"[^>]*><v>46341<\/v>/);
  });
  it.each([
    // joués, non joués, ligne du total, montant, lignes de titre
    [6, 0, 25, 300, [18]],
    [15, 0, 34, 750, [18]],
    [12, 0, 31, 600, [18]],
    [2, 1, 23, 110, [18, 21]],
    [14, 3, 37, 730, [18, 33]],
    [0, 3, 22, 30, [18]],
  ])(
    'ne garde que les lignes utiles : %i joués, %i non joués',
    async (n, non, ligneTotal, montant, titres) => {
      const xml = await feuille(n, non);
      expect(xml).toMatch(
        new RegExp(
          `<c r="G${ligneTotal}"[^>]*><f>SUM\\(G19:G${ligneTotal - 1}\\)</f><v>${montant}</v>`,
        ),
      );
      expect(xml).toMatch(new RegExp(`<c r="H${ligneTotal + 3}"[^>]*><is><t>31/12/2026`));
      expect(xml.includes('RENCONTRES NON JOU')).toBe(non > 0);
      expect(xml.includes('ARBITRE SENIOR')).toBe(n > 0);

      const lignes = [...xml.matchAll(/<row [^>]*?r="(\d+)"/g)].map((m) => Number(m[1]));
      expect(lignes).toEqual(lignes.map((_, i) => i + 1));
      for (const [, l, cellules] of xml.matchAll(/<row [^>]*?r="(\d+)"[^>]*>(.*?)<\/row>/gs)) {
        for (const [, c] of cellules.matchAll(/<c r="[A-Z]+(\d+)"/g)) expect(c).toBe(l);
      }
      const fusions = [...xml.matchAll(/<mergeCell ref="([^"]+)"/g)].map((m) => m[1]);
      expect(fusions).toEqual([
        'C9:F9',
        'G13:H13',
        'D15:G15',
        ...titres.map((t) => `B${t}:H${t}`),
        `E${ligneTotal}:F${ligneTotal}`,
      ]);
      expect(xml).toContain(`<mergeCells count="${fusions.length}">`);
    },
  );
  it('est livré avec un formulaire sans données personnelles', async () => {
    const zip = await JSZip.loadAsync(vierge);
    const tout = (
      await Promise.all(
        Object.values(zip.files)
          .filter((f) => /xml|rels/.test(f.name))
          .map((f) => f.async('string')),
      )
    ).join('');
    expect(tout).not.toMatch(/ANESI|SCUF|MARTIGUA|dc:creator/);
  });
});

describe('page PDF', () => {
  it('ne montre que les sections et les lignes utiles', () => {
    const page = (n: number, non: number) => pageReleve(contenu(n, non), 'data:logo', null);
    expect(page(2, 0)).not.toMatch(/NON JOUÉES|SUIVIS|<tr><td><\/td>/);
    expect(page(2, 1)).toContain('RENCONTRES NON JOUÉES TOUTES CATÉGORIES - Indemnité 10€');
    expect(page(2, 1)).toContain('110,00 €');
    expect(page(0, 1)).not.toContain('ARBITRE SENIOR');
  });
  it('échappe les textes et ne montre la signature que si elle est fournie', () => {
    const sans = pageReleve(contenu(2), 'data:logo', null);
    expect(sans).not.toContain('<CO>');
    expect(sans).not.toContain('class="signature"');
    expect(sans).toContain('100,00 €');
    expect(pageReleve(contenu(2), 'data:logo', 'data:image/png;base64,AA')).toContain(
      'class="signature"',
    );
  });
});
