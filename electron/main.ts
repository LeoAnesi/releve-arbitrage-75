import { BrowserWindow, app, dialog, ipcMain, net, protocol, shell } from 'electron';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { basename, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import logo from '../assets/logo.jpg';
import vierge from '../assets/releve-vierge.xlsx';
import { total } from '../shared/montants';
import { saisonDe, versIso } from '../shared/periode';
import type { Api, Arbitre, DemandeReleve, Periode } from '../shared/types';
import type { ContenuReleve } from './contenu';
import { genererExcel } from './excel';
import { IHand, SessionExpiree } from './ihand';
import { pageReleve } from './page-pdf';
import { chiffrementDisponible, stockage } from './stockage';

// Variables réservées aux essais : ignorées dans l'exécutable distribué.
const essai = app.isPackaged ? {} : process.env;
const IHAND = essai['IHAND_URL'] ?? 'https://ihand-arbitrage.ffhandball.org';
if (essai['DOSSIER_DONNEES']) app.setPath('userData', essai['DOSSIER_DONNEES']);

const INTERFACE = join(__dirname, 'interface', 'browser');
const ACCUEIL = 'app://interface/index.html';

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true } },
]);

let fenetre: BrowserWindow;
let ihand: IHand;
let arbitre: Arbitre | null = null;
/** Pages servies le temps d'une conversion en PDF ; rien n'est écrit sur le disque. */
const pagesTemporaires = new Map<string, string>();

function compteActif(): Arbitre {
  if (!arbitre) throw new Error("Connecte-toi d'abord à IHand.");
  return arbitre;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

function verifierPeriode(p: Periode): void {
  if (!ISO.test(p.debut) || !ISO.test(p.fin) || p.debut > p.fin)
    throw new Error("La période choisie n'est pas valide.");
}

const saisonActive = () => stockage.reglages().saison ?? saisonDe(new Date());

function contenuDe({ lignes, periode }: DemandeReleve): ContenuReleve {
  verifierPeriode(periode);
  if (!lignes.length) throw new Error('Choisis au moins un match à déclarer.');
  for (const l of lignes) {
    if (
      !ISO.test(l.date) ||
      !/^\d{2}:\d{2}$/.test(l.heure) ||
      !Number.isFinite(l.montant) ||
      l.montant < 0
    ) {
      throw new Error(`Date, heure ou montant invalide pour « ${l.rencontre} ».`);
    }
  }
  return {
    lignes,
    periode,
    arbitre: compteActif().nom,
    saison: saisonActive(),
    tarifs: stockage.reglages().tarifs,
    date: versIso(new Date()),
  };
}

async function versPdf(html: string): Promise<Uint8Array> {
  const id = randomUUID();
  pagesTemporaires.set(id, html);
  const f = new BrowserWindow({
    show: false,
    webPreferences: { sandbox: true, javascript: false },
  });
  try {
    await f.loadURL(`app://document/${id}`);
    return await f.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true });
  } finally {
    pagesTemporaires.delete(id);
    f.destroy();
  }
}

async function reprendre(): Promise<Arbitre | null> {
  arbitre = await ihand.arbitreConnecte();
  const memo = arbitre ? null : stockage.connexion();
  if (memo) arbitre = await ihand.connecter(memo.identifiant, memo.motDePasse);
  return arbitre;
}

async function lireMatchs(p: Periode) {
  try {
    return await ihand.matchs(p);
  } catch (e) {
    // Session expirée : une seule reconnexion, si les identifiants sont mémorisés.
    if (!(e instanceof SessionExpiree) || !(await reprendre())) throw e;
    return ihand.matchs(p);
  }
}

const api: Api = {
  async etat() {
    return {
      identifiant: stockage.connexion()?.identifiant ?? null,
      chiffrementDisponible: chiffrementDisponible(),
      reglages: stockage.reglages(),
    };
  },
  async connecter({ identifiant, motDePasse, memoriser }) {
    arbitre = await ihand.connecter(identifiant, motDePasse);
    stockage.memoriserConnexion(memoriser ? { identifiant, motDePasse } : null);
    return arbitre;
  },
  reprendre,
  async deconnecter() {
    arbitre = null;
    stockage.memoriserConnexion(null);
    await ihand.deconnecter();
  },
  async matchs(periode) {
    verifierPeriode(periode);
    const matchs = await lireMatchs(periode);
    const declares = new Set(stockage.releves(compteActif().compte).flatMap((r) => r.matchs));
    return matchs.map((m) => ({
      ...m,
      dejaDeclare: declares.has(m.id),
      statut: declares.has(m.id) ? 'ignore' : 'joue',
      montantManuel: null,
    }));
  },
  async enregistrerReglages(r) {
    const { indemnite, deplacement, nonJoue } = r.tarifs;
    if (![indemnite, deplacement, nonJoue].every((n) => Number.isFinite(n) && n >= 0))
      throw new Error('Les tarifs doivent être des montants positifs.');
    if (r.saison !== null && !(Number.isInteger(r.saison) && r.saison >= 2000 && r.saison <= 2100))
      throw new Error("La saison n'est pas valide.");
    stockage.definirReglages({ tarifs: { indemnite, deplacement, nonJoue }, saison: r.saison });
  },
  async signature() {
    return stockage.signature(compteActif().compte);
  },
  async definirSignature(image) {
    if (image !== null && !/^data:image\/png;base64,[\w+/=]{1,4000000}$/.test(image))
      throw new Error("Cette image de signature n'est pas utilisable.");
    stockage.definirSignature(compteActif().compte, image);
  },
  async apercu(d) {
    return pageReleve(contenuDe(d), logo, stockage.signature(compteActif().compte));
  },
  async enregistrer({ signer, ...demande }) {
    const contenu = contenuDe(demande);
    const { compte, nom } = compteActif();
    const signature = signer ? stockage.signature(compte) : null;
    if (signer && !signature) throw new Error("Ajoute d'abord ta signature dans les réglages.");

    const p = demande.periode;
    const suffixe =
      p.debut.slice(0, 7) === p.fin.slice(0, 7) ? p.debut.slice(0, 7) : `${p.debut}_${p.fin}`;
    const r = await dialog.showSaveDialog(fenetre, {
      title: 'Enregistrer le relevé (PDF et Excel)',
      defaultPath: join(
        app.getPath('documents'),
        `Releve_frais_arbitrage_${nom.replace(/[^\p{L}\d]+/gu, '_')}_${suffixe}.pdf`,
      ),
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    });
    if (r.canceled || !r.filePath) return null;
    const pdf = /\.pdf$/i.test(r.filePath) ? r.filePath : `${r.filePath}.pdf`;
    const excel = pdf.replace(/\.pdf$/i, '.xlsx');
    if (existsSync(excel)) {
      const { response } = await dialog.showMessageBox(fenetre, {
        type: 'question',
        message: `« ${basename(excel)} » existe déjà. Le remplacer ?`,
        buttons: ['Annuler', 'Remplacer'],
        defaultId: 0,
        cancelId: 0,
      });
      if (response !== 1) return null;
    }

    // Les deux documents sont prêts avant d'écrire quoi que ce soit.
    const [contenuPdf, contenuExcel] = await Promise.all([
      versPdf(pageReleve(contenu, logo, signature)),
      genererExcel(vierge, contenu),
    ]);
    try {
      await writeFile(excel, contenuExcel);
      await writeFile(pdf, contenuPdf);
    } catch (e) {
      throw new Error(
        "Impossible d'écrire les fichiers. S'ils sont ouverts dans une autre application, ferme-les puis réessaie.",
        { cause: e },
      );
    }
    const id = randomUUID();
    stockage.ajouterReleve(compte, {
      id,
      creeLe: new Date().toISOString(),
      periode: p,
      total: total(contenu.lignes),
      matchs: contenu.lignes.map((l) => l.id),
      pdf,
    });
    return id;
  },
  async releves() {
    return stockage.releves(compteActif().compte);
  },
  async annulerReleve(id) {
    stockage.retirerReleve(compteActif().compte, id);
  },
  async ouvrir(id) {
    const releve = stockage.releves(compteActif().compte).find((r) => r.id === id);
    if (!releve || !existsSync(releve.pdf))
      throw new Error('Le fichier a été déplacé ou supprimé.');
    shell.showItemInFolder(releve.pdf);
  },
};

function servirInterface(): void {
  protocol.handle('app', (requete) => {
    const url = new URL(requete.url);
    if (url.host === 'document') {
      const html = pagesTemporaires.get(url.pathname.slice(1));
      return new Response(html ?? '', {
        status: html ? 200 : 404,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    }
    const fichier = resolve(join(INTERFACE, decodeURIComponent(url.pathname)));
    if (!fichier.startsWith(INTERFACE + sep)) return new Response('', { status: 404 });
    return net.fetch(pathToFileURL(fichier).href);
  });
}

function creerFenetre(): void {
  fenetre = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    title: 'Relevé Arbitrage 75',
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  fenetre.setMenuBarVisibility(false);
  fenetre.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  fenetre.webContents.on('will-navigate', (e) => e.preventDefault());
  // La fenêtre IHand invisible ne doit pas garder l'application en vie.
  fenetre.on('closed', () => {
    ihand.fermer();
    app.quit();
  });
  void fenetre.loadURL(ACCUEIL);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (fenetre.isMinimized()) fenetre.restore();
    fenetre.focus();
  });
  void app.whenReady().then(() => {
    servirInterface();
    ihand = new IHand(IHAND);
    for (const [nom, action] of Object.entries(api)) {
      ipcMain.handle(nom, async (e, argument: unknown) => {
        if (e.sender !== fenetre.webContents || e.senderFrame !== fenetre.webContents.mainFrame)
          return { erreur: 'Appel refusé.' };
        try {
          return { valeur: await (action as (a: unknown) => Promise<unknown>)(argument) };
        } catch (err) {
          return { erreur: err instanceof Error ? err.message : String(err) };
        }
      });
    }
    creerFenetre();
  });
}
