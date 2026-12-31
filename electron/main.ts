import { app, type BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

import logo from '../assets/logo.jpg';
import vierge from '../assets/releve-vierge.xlsx';
import { total } from '../shared/montants';
import { saisonDe, versIso } from '../shared/periode';
import type { Api, Arbitre, DemandeReleve, Periode } from '../shared/types';
import type { ContenuReleve } from './contenu';
import {
  nomDuFichier,
  verifierLignes,
  verifierPeriode,
  verifierReglages,
  verifierSignature,
} from './demandes';
import { genererExcel } from './excel';
import { IHand, SessionExpiree } from './ihand';
import { creerFenetre, declarerProtocole, servirInterface, versPdf } from './interface';
import { pageReleve } from './page-pdf';
import { chiffrementDisponible, stockage } from './stockage';

// Variables réservées aux essais : ignorées dans l'exécutable distribué.
const essai = app.isPackaged ? {} : process.env;
const IHAND = essai['IHAND_URL'] ?? 'https://ihand-arbitrage.ffhandball.org';
if (essai['DOSSIER_DONNEES']) app.setPath('userData', essai['DOSSIER_DONNEES']);

declarerProtocole();

let fenetre: BrowserWindow;
let ihand: IHand;
let arbitre: Arbitre | null = null;

function compteActif(): Arbitre {
  if (!arbitre) throw new Error("Connecte-toi d'abord à IHand.");

  return arbitre;
}

const saisonActive = () => stockage.reglages().saison ?? saisonDe(new Date());

function contenuDe({ lignes, periode }: DemandeReleve): ContenuReleve {
  verifierPeriode(periode);
  verifierLignes(lignes);

  return {
    lignes,
    periode,
    arbitre: compteActif().nom,
    saison: saisonActive(),
    tarifs: stockage.reglages().tarifs,
    date: versIso(new Date()),
  };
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

/** Demande où enregistrer les deux documents ; null si l'utilisateur renonce. */
async function choisirFichiers(nomPropose: string): Promise<{ pdf: string; excel: string } | null> {
  const r = await dialog.showSaveDialog(fenetre, {
    title: 'Enregistrer le relevé (PDF et Excel)',
    defaultPath: join(app.getPath('documents'), nomPropose),
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (r.canceled || !r.filePath) return null;
  const pdf = /\.pdf$/i.test(r.filePath) ? r.filePath : `${r.filePath}.pdf`;
  const excel = pdf.replace(/\.pdf$/i, '.xlsx');
  if (!existsSync(excel)) return { pdf, excel };
  const { response } = await dialog.showMessageBox(fenetre, {
    type: 'question',
    message: `« ${basename(excel)} » existe déjà. Le remplacer ?`,
    buttons: ['Annuler', 'Remplacer'],
    defaultId: 0,
    cancelId: 0,
  });

  return response === 1 ? { pdf, excel } : null;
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
    stockage.definirReglages(verifierReglages(r));
  },
  async signature() {
    return stockage.signature(compteActif().compte);
  },
  async definirSignature(image) {
    verifierSignature(image);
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

    const fichiers = await choisirFichiers(nomDuFichier(nom, demande.periode));
    if (!fichiers) return null;
    // Les deux documents sont prêts avant d'écrire quoi que ce soit.
    const [pdf, excel] = await Promise.all([
      versPdf(pageReleve(contenu, logo, signature)),
      genererExcel(vierge, contenu),
    ]);
    try {
      await writeFile(fichiers.excel, excel);
      await writeFile(fichiers.pdf, pdf);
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
      periode: demande.periode,
      total: total(contenu.lignes),
      matchs: contenu.lignes.map((l) => l.id),
      pdf: fichiers.pdf,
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
    if (!releve || !existsSync(releve.pdf)) {
      throw new Error('Le fichier a été déplacé ou supprimé.');
    }
    shell.showItemInFolder(releve.pdf);
  },
};

function exposerApi(): void {
  for (const [nom, action] of Object.entries(api)) {
    ipcMain.handle(nom, async (e, argument: unknown) => {
      const { webContents } = fenetre;
      if (e.sender !== webContents || e.senderFrame !== webContents.mainFrame) {
        return { erreur: 'Appel refusé.' };
      }
      try {
        return { valeur: await (action as (a: unknown) => Promise<unknown>)(argument) };
      } catch (err) {
        return { erreur: err instanceof Error ? err.message : String(err) };
      }
    });
  }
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
    exposerApi();
    // La fenêtre IHand invisible ne doit pas garder l'application en vie.
    fenetre = creerFenetre(() => {
      ihand.fermer();
      app.quit();
    });
  });
}
