/* Parcours complet dans la vraie application, sur la réplique d'IHand. */
import electron from 'electron';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron } from 'playwright-core';

import { demarrer } from './replique.mjs';

const ihand = await demarrer();
const dossier = mkdtempSync(join(tmpdir(), 'releve-'));
const captures = process.env.CAPTURES;
const pdf = join(dossier, 'releve.pdf');

async function lancer() {
  const app = await _electron.launch({
    executablePath: electron,
    args: [...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), '.'],
    env: {
      ...process.env,
      IHAND_URL: ihand.url,
      DOSSIER_DONNEES: join(dossier, 'donnees'),
      CHIFFREMENT_FACTICE: '1',
    },
  });
  await app.evaluate(({ dialog, shell }, chemin) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: chemin });
    shell.showItemInFolder = () => {};
  }, pdf);
  const page = await app.firstWindow();
  page.setDefaultTimeout(20_000);
  page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()));
  page.on('pageerror', (e) => console.log('ERREUR PAGE', e.message));

  return { app, page };
}
/** L'affichage suit l'action à l'image suivante : on laisse un court délai. */
async function attendre(lire, attendu) {
  for (let i = 0; i < 20; i++) {
    if (JSON.stringify(await lire()) === JSON.stringify(attendu)) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.deepEqual(await lire(), attendu);
}
const capturer = async (page, nom) =>
  captures && (await page.screenshot({ path: join(captures, `${nom}.png`) }));

let { app, page } = await lancer();
try {
  // Mauvais mot de passe, puis connexion mémorisée.
  await page.getByLabel('Identifiant').fill('demo');
  await page.getByLabel('Mot de passe').fill('faux');
  await capturer(page, '1-connexion');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.getByText('Connexion refusée par IHand').waitFor({ timeout: 40_000 });
  await page.getByLabel('Mot de passe').fill('demo');
  await page.getByLabel('Rester connecté').check();
  await page.getByRole('button', { name: 'Se connecter' }).click();

  // Récap : ni OTM, ni futur, ni match pas encore commencé.
  await page.getByText('MODELE ALIX').waitFor();
  const lignes = page.locator('app-recap tbody tr');
  await lignes.first().waitFor();
  const rencontres = () =>
    page.getByLabel('Rencontre', { exact: true }).evaluateAll((l) => l.map((i) => i.value));
  const montants = () =>
    page.getByLabel('Montant', { exact: true }).evaluateAll((l) => l.map((i) => i.value));
  assert.deepEqual(await rencontres(), [
    'SANS LIEU HB - INCONNU HB',
    'PREMIER HB - SUIVANT HB',
    'DEUXIEME HB - ENCHAINE & CO',
  ]);
  assert.deepEqual(await montants(), ['50', '50', '40']);
  assert.ok(
    !ihand.vues.some((v) => v.includes('frais_new')),
    'la calculette ne doit jamais être ouverte',
  );
  await page.getByText('dont 1 sans lieu').waitFor();
  await capturer(page, '2-recap');

  // Premier match à ne pas déclarer : le déplacement passe au suivant. Non joué : il garde le déplacement.
  const statut = page.getByLabel('Statut de PREMIER HB - SUIVANT HB');
  assert.equal(await statut.inputValue(), 'joue');
  await statut.selectOption('Ne pas déclarer');
  await attendre(montants, ['50', '50', '50']);
  await statut.selectOption('Non joué');
  await attendre(montants, ['50', '10', '40']);
  await page.getByText('3 matchs à déclarer, dont 1 non joué').waitFor();
  await page.getByLabel('Lieu', { exact: true }).first().fill('Gymnase Reuilly');
  await page.getByLabel('Lieu', { exact: true }).first().blur();
  assert.equal(await page.getByText('sans lieu').count(), 0);
  await page.getByText(/Total : 100,00/).waitFor();

  // Signature : photo sur papier gris.
  await page.getByRole('tab', { name: 'Réglages' }).click();
  const photo = await page.evaluate(() => {
    const c = document.createElement('canvas');
    [c.width, c.height] = [600, 300];
    const x = c.getContext('2d');
    x.fillStyle = '#c9c7c2';
    x.fillRect(0, 0, 600, 300);
    x.strokeStyle = '#16245c';
    x.lineWidth = 7;
    x.beginPath();
    x.moveTo(120, 190);
    x.bezierCurveTo(180, 20, 230, 300, 280, 150);
    x.bezierCurveTo(330, 60, 340, 260, 480, 120);
    x.stroke();

    return c.toDataURL('image/jpeg').split(',')[1];
  });
  const image = join(dossier, 'signature.jpg');
  writeFileSync(image, Buffer.from(photo, 'base64'));
  await page.locator('app-reglages input[type=file]').setInputFiles(image);
  await page.getByAltText('Ta signature').waitFor();
  await capturer(page, '3-reglages');

  // Aperçu, puis enregistrement signé.
  await page.getByRole('tab', { name: 'Nouveau relevé' }).click();
  await page.getByRole('button', { name: "Voir l'aperçu" }).click();
  await page.frameLocator('iframe').getByText('100,00 €').waitFor();
  await page.frameLocator('iframe').getByText('RENCONTRES NON JOUÉES').waitFor();
  assert.equal(await page.frameLocator('iframe').getByText('SUIVIS').count(), 0);
  await page.frameLocator('iframe').getByAltText('Signature').waitFor();
  await capturer(page, '4-apercu');
  await page.getByRole('button', { name: 'Signer et enregistrer' }).click();
  await page.getByText('Relevé enregistré en PDF et en Excel').waitFor();
  assert.equal(readFileSync(pdf).subarray(0, 5).toString(), '%PDF-');
  assert.ok(existsSync(pdf.replace('.pdf', '.xlsx')));
  assert.equal(await page.getByText('Déjà déclaré', { exact: true }).count(), 3);

  // Session IHand expirée : reconnexion automatique.
  ihand.expirer();
  await page.getByRole('button', { name: 'Récupérer les matchs' }).click();
  await page.getByText('3 matchs ont déjà été déclarés').waitFor();

  // Redémarrage : connexion et historique retrouvés, puis annulation.
  await app.close();
  ({ app, page } = await lancer());
  await page.getByText('3 matchs ont déjà été déclarés').waitFor();
  await page.getByRole('tab', { name: 'Relevés enregistrés' }).click();
  await page.getByRole('button', { name: 'Annuler ce relevé' }).click();
  await capturer(page, '5-releves');
  await page.getByRole('button', { name: "Confirmer l'annulation" }).click();
  await page.getByText('Aucun relevé enregistré').waitFor();
  await page.getByRole('tab', { name: 'Nouveau relevé' }).click();
  await page
    .getByRole('radio', { name: 'Le mois dernier' })
    .or(page.getByRole('button', { name: 'Le mois dernier' }))
    .first()
    .click();
  await page.getByText(/arbitrés? du 0?1/).waitFor();
  await capturer(page, '6-mois-dernier');

  // Rien de sensible en clair sur le disque (le chiffrement factice des tests n'est qu'un encodage).
  const donnees = readFileSync(join(dossier, 'donnees', 'donnees.json'), 'utf8');
  assert.ok(!donnees.includes('"demo"') && !donnees.includes('data:image'));

  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await page.getByText('Connexion à IHand', { exact: true }).waitFor();
  console.log(`Parcours complet réussi. Fichiers : ${dossier}`);
} catch (e) {
  await page.screenshot({ path: join(captures ?? dossier, 'echec.png') }).catch(() => {});
  console.error(e);
  process.exitCode = 1;
} finally {
  await app.close().catch(() => {});
  ihand.fermer();
}
