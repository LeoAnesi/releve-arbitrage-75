import { BrowserWindow, session, type Session } from 'electron';

import { versHeure, versIso } from '../shared/periode';
import type { Arbitre, Match, Periode } from '../shared/types';
import {
  type FicheBrute,
  lireArbitre,
  lireSalle,
  matchsArbitres,
  nombrePassees,
  nommerLieu,
  SCRIPT_FICHES,
} from './ihand-pages';

const DELAI_PAGE = 30_000;
const DELAI_CONNEXION = 15_000;

export class SessionExpiree extends Error {
  constructor() {
    super('La session IHand a expiré. Reconnecte-toi.');
  }
}

/** Pilote IHand dans une fenêtre invisible : faute d'API, on lit les pages du site. */
export class IHand {
  private fenetre: BrowserWindow | null = null;
  private readonly session: Session;
  private readonly lieux = new Map<string, string>();

  constructor(private readonly base: string) {
    // Sans préfixe « persist: », les cookies disparaissent à la fermeture de l'application.
    this.session = session.fromPartition('ihand');
    this.session.setPermissionRequestHandler((_wc, _permission, repondre) => repondre(false));
  }

  private page(): BrowserWindow {
    if (this.fenetre && !this.fenetre.isDestroyed()) return this.fenetre;
    const f = new BrowserWindow({
      show: false,
      width: 1300,
      height: 900,
      webPreferences: { session: this.session, sandbox: true },
    });
    f.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    f.webContents.on('will-navigate', (e) => {
      if (new URL(e.url).origin !== new URL(this.base).origin) e.preventDefault();
    });

    return (this.fenetre = f);
  }

  private async ouvrir(parametres: string): Promise<string> {
    const f = this.page();
    let minuteur: NodeJS.Timeout | undefined;
    const delai = new Promise<never>((_, rejeter) => {
      minuteur = setTimeout(() => rejeter(new Error('délai dépassé')), DELAI_PAGE);
    });
    try {
      await Promise.race([f.loadURL(`${this.base}/index.php${parametres}`), delai]);
    } catch (e) {
      throw new Error('IHand ne répond pas. Vérifie ta connexion internet, puis réessaie.', {
        cause: e,
      });
    } finally {
      clearTimeout(minuteur);
    }

    return this.texte();
  }

  private texte(): Promise<string> {
    return this.page().webContents.executeJavaScript(
      'document.body ? document.body.innerText : ""',
    );
  }

  async arbitreConnecte(): Promise<Arbitre | null> {
    return lireArbitre(await this.ouvrir('?file=compte'));
  }

  /** Remplit la vraie page de connexion et laisse IHand faire son propre traitement. */
  async connecter(identifiant: string, motDePasse: string): Promise<Arbitre> {
    await this.session.clearStorageData();
    await this.ouvrir('');
    const envoye: boolean = await this.page().webContents.executeJavaScript(`(() => {
      const l = document.querySelector("#entered_login");
      const p = document.querySelector("#entered_password");
      const b = document.querySelector("input[type=submit], button[type=submit], input[type=image]");
      if (!l || !p || !b) return false;
      for (const [champ, valeur] of [[l, ${JSON.stringify(identifiant)}], [p, ${JSON.stringify(motDePasse)}]]) {
        champ.focus();
        champ.value = valeur;
        champ.dispatchEvent(new Event("input", { bubbles: true }));
        champ.dispatchEvent(new Event("change", { bubbles: true }));
      }
      setTimeout(() => b.click(), 0);
      return true;
    })()`);
    if (!envoye)
      throw new Error(
        "Le formulaire de connexion d'IHand est introuvable : le site a peut-être changé.",
      );

    const fin = Date.now() + DELAI_CONNEXION;
    while (Date.now() < fin) {
      await new Promise((r) => setTimeout(r, 300));
      // La page peut être en cours de remplacement : on réessaie au tour suivant.
      const arbitre = lireArbitre(await this.texte().catch(() => ''));
      if (arbitre) return arbitre;
    }
    const arbitre = await this.arbitreConnecte();
    if (!arbitre)
      throw new Error('Connexion refusée par IHand. Vérifie ton identifiant et ton mot de passe.');

    return arbitre;
  }

  deconnecter(): Promise<void> {
    return this.session.clearStorageData();
  }

  async matchs(periode: Periode): Promise<Match[]> {
    const texte = await this.ouvrir('?file=compte');
    if (!lireArbitre(texte)) throw new SessionExpiree();
    const fiches: FicheBrute[] = await this.page().webContents.executeJavaScript(SCRIPT_FICHES);
    // Mieux vaut s'arrêter que produire un relevé incomplet.
    if (nombrePassees(texte) !== fiches.filter((f) => f.section === 'passées').length) {
      throw new Error(
        "Tous les matchs annoncés par IHand n'ont pas pu être lus : le site a peut-être changé.",
      );
    }
    const d = new Date();
    const matchs: Match[] = [];
    for (const m of matchsArbitres(fiches, periode, `${versIso(d)} ${versHeure(d)}`))
      matchs.push({ ...m, lieu: await this.lieu(m.id) });

    return matchs;
  }

  /** Un lieu introuvable ne bloque pas le relevé : l'interface le signale. */
  private async lieu(id: string): Promise<string> {
    if (!/^\d+$/.test(id)) return '';
    const connu = this.lieux.get(id);
    if (connu) return connu;
    const lieu = nommerLieu(lireSalle(await this.ouvrir(`?file=matchs&id=${id}`).catch(() => '')));
    if (lieu) this.lieux.set(id, lieu);

    return lieu;
  }

  fermer(): void {
    this.fenetre?.destroy();
  }
}
