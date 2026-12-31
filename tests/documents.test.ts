import JSZip from 'jszip';
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { genererExcel } from '../electron/excel';
import { pageReleve } from '../electron/page-pdf';
import type { ContenuReleve } from '../electron/contenu';

const contenu = (n: number): ContenuReleve => ({
  arbitre: 'MODELE ALIX', periode: { debut: '2026-09-01', fin: '2026-12-31' }, saison: 2026, tarifs: { indemnite: 40, deplacement: 10 }, date: '2026-12-31',
  lignes: Array.from({ length: n }, (_, i) => ({
    id: String(i), rencontre: `EQUIPE ${i + 1} & <CO> - VISITEUR`, competition: '+16 ANS MASCULINS', date: '2026-11-15', heure: '18:30', lieu: 'Gymnase Poliveau', montant: 50,
  })),
});
const vierge = readFileSync('assets/releve-vierge.xlsx');

async function feuille(n: number) {
  const x = await genererExcel(vierge, contenu(n));
  if (process.env['SORTIE']) writeFileSync(`${process.env['SORTIE']}/releve-${n}.xlsx`, x);
  return (await JSZip.loadAsync(x)).file('xl/worksheets/sheet1.xml')!.async('string');
}

describe('Excel', () => {
  it('remplit le formulaire', async () => {
    const xml = await feuille(6);
    for (const t of ['SAISON 2026/2027', 'Septembre à décembre 2026', 'MODELE ALIX', 'EQUIPE 6 &amp; &lt;CO', '31/12/2026']) expect(xml).toContain(t);
    expect(xml).toMatch(/<c r="G39"[^>]*><f>SUM\(G19:G30\)<\/f><v>300<\/v>/);
    expect(xml).toMatch(/<c r="D19"[^>]*><v>46341<\/v>/);
  });
  it('ajoute des lignes au-delà de 12 et étend le total', async () => {
    const xml = await feuille(15);
    expect(xml).toMatch(/<c r="G42"[^>]*><f>SUM\(G19:G33\)<\/f><v>750<\/v>/);
    expect(xml).toContain('ref="B34:H34"');
    const lignes = [...xml.matchAll(/<row [^>]*?r="(\d+)"/g)].map((m) => Number(m[1]));
    expect(lignes).toEqual([...new Set(lignes)].sort((a, b) => a - b));
  });
  it('est livré avec un formulaire sans données personnelles', async () => {
    const zip = await JSZip.loadAsync(vierge);
    const tout = (await Promise.all(Object.values(zip.files).filter((f) => /xml|rels/.test(f.name)).map((f) => f.async('string')))).join('');
    expect(tout).not.toMatch(/ANESI|SCUF|MARTIGUA|dc:creator/);
  });
});

describe('page PDF', () => {
  it('échappe les textes et ne montre la signature que si elle est fournie', () => {
    const sans = pageReleve(contenu(2), 'data:logo', null);
    expect(sans).not.toContain('<CO>');
    expect(sans).not.toContain('class="signature"');
    expect(sans).toContain('100,00 €');
    expect(pageReleve(contenu(2), 'data:logo', 'data:image/png;base64,AA')).toContain('class="signature"');
  });
});
