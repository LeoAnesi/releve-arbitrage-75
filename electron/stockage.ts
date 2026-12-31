import { app, safeStorage } from 'electron';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { type Reglages, REGLAGES_PAR_DEFAUT, type ReleveEnregistre } from '../shared/types';

interface Compte {
  releves: ReleveEnregistre[];
  /** Image de signature chiffrée, en base64. */
  signature?: string;
}

interface Donnees {
  /** Identifiant et mot de passe, chiffrés ensemble. */
  connexion?: string;
  reglages: Reglages;
  comptes: Record<string, Compte>;
}

const chemin = () => join(app.getPath('userData'), 'donnees.json');

function lire(): Donnees {
  const vide: Donnees = { reglages: REGLAGES_PAR_DEFAUT, comptes: {} };
  let contenu: string;
  try {
    contenu = readFileSync(chemin(), 'utf8');
  } catch {
    return vide;
  }
  try {
    return { ...vide, ...(JSON.parse(contenu) as Partial<Donnees>) };
  } catch {
    // Un fichier abîmé est mis de côté, pas écrasé : il contient l'historique des relevés.
    renameSync(chemin(), `${chemin()}.abime-${Date.now()}`);

    return vide;
  }
}

function modifier(changer: (d: Donnees) => void): void {
  const d = lire();
  changer(d);
  const temporaire = `${chemin()}.tmp`;
  writeFileSync(temporaire, JSON.stringify(d, null, 2), { mode: 0o600 });
  renameSync(temporaire, chemin());
}

/** Sous Linux sans trousseau, Electron se rabat sur un chiffrement factice : on le refuse. */
export function chiffrementDisponible(): boolean {
  if (!app.isPackaged && process.env['CHIFFREMENT_FACTICE']) {
    // Tests automatiques sous Linux seulement.
    safeStorage.setUsePlainTextEncryption(true);

    return true;
  }

  return (
    safeStorage.isEncryptionAvailable() &&
    (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text')
  );
}

const chiffrer = (s: string) => safeStorage.encryptString(s).toString('base64');

function dechiffrer(s: string | undefined): string | null {
  if (!s || !chiffrementDisponible()) return null;
  try {
    return safeStorage.decryptString(Buffer.from(s, 'base64'));
  } catch {
    return null;
  }
}

const compteDe = (d: Donnees, id: string): Compte => (d.comptes[id] ??= { releves: [] });

export const stockage = {
  connexion(): { identifiant: string; motDePasse: string } | null {
    const c = dechiffrer(lire().connexion);

    return c ? (JSON.parse(c) as { identifiant: string; motDePasse: string }) : null;
  },
  memoriserConnexion(c: { identifiant: string; motDePasse: string } | null): void {
    modifier((d) => {
      if (c && chiffrementDisponible()) d.connexion = chiffrer(JSON.stringify(c));
      else delete d.connexion;
    });
  },
  /** Complète les réglages enregistrés par une version qui ne connaissait pas tous les tarifs. */
  reglages(): Reglages {
    const { saison, tarifs } = lire().reglages;

    return { saison, tarifs: { ...REGLAGES_PAR_DEFAUT.tarifs, ...tarifs } };
  },
  definirReglages: (r: Reglages) => modifier((d) => (d.reglages = r)),
  signature: (compte: string) => dechiffrer(lire().comptes[compte]?.signature),
  definirSignature(compte: string, image: string | null): void {
    if (image && !chiffrementDisponible())
      throw new Error(
        "Le chiffrement n'est pas disponible sur cet ordinateur : la signature n'a pas été enregistrée.",
      );
    modifier((d) => {
      if (image) compteDe(d, compte).signature = chiffrer(image);
      else delete compteDe(d, compte).signature;
    });
  },
  releves: (compte: string) => lire().comptes[compte]?.releves ?? [],
  ajouterReleve: (compte: string, r: ReleveEnregistre) =>
    modifier((d) => compteDe(d, compte).releves.unshift(r)),
  retirerReleve: (compte: string, id: string) =>
    modifier((d) => {
      const c = compteDe(d, compte);
      c.releves = c.releves.filter((r) => r.id !== id);
    }),
};
