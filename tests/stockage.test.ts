import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { chiffrementDisponible, stockage } from '../electron/stockage';
import { REGLAGES_PAR_DEFAUT, type ReleveEnregistre } from '../shared/types';

const electron = vi.hoisted(() => ({
  dossier: '',
  app: { isPackaged: true, getPath: () => electron.dossier },
  safeStorage: {
    isEncryptionAvailable: vi.fn(() => true),
    getSelectedStorageBackend: vi.fn(() => 'gnome_libsecret'),
    setUsePlainTextEncryption: vi.fn(),
    encryptString: (s: string) => Buffer.from(`chiffré:${s}`),
    decryptString(b: Buffer) {
      const s = b.toString();
      if (!s.startsWith('chiffré:')) throw new Error('illisible');

      return s.slice('chiffré:'.length);
    },
  },
}));
vi.mock('electron', () => electron);

const fichier = () => join(electron.dossier, 'donnees.json');
const enregistrer = (d: unknown) => writeFileSync(fichier(), JSON.stringify(d));
const releve = (id: string): ReleveEnregistre => ({
  id,
  creeLe: '2026-12-31T10:00:00.000Z',
  periode: { debut: '2026-09-01', fin: '2026-12-31' },
  total: 50,
  matchs: ['1'],
  pdf: '/tmp/r.pdf',
});

beforeEach(() => {
  electron.dossier = mkdtempSync(join(tmpdir(), 'stockage-'));
  electron.app.isPackaged = true;
  electron.safeStorage.isEncryptionAvailable.mockReturnValue(true);
  electron.safeStorage.getSelectedStorageBackend.mockReturnValue('gnome_libsecret');
  vi.stubEnv('CHIFFREMENT_FACTICE', undefined);
});
afterEach(() => {
  rmSync(electron.dossier, { recursive: true });
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const systeme = (nom: NodeJS.Platform) => vi.spyOn(process, 'platform', 'get').mockReturnValue(nom);

describe('chiffrement', () => {
  it('refuse le chiffrement factice de Linux', () => {
    systeme('linux');
    expect(chiffrementDisponible()).toBe(true);
    electron.safeStorage.getSelectedStorageBackend.mockReturnValue('basic_text');
    expect(chiffrementDisponible()).toBe(false);
    systeme('win32');
    expect(chiffrementDisponible()).toBe(true);
    electron.safeStorage.isEncryptionAvailable.mockReturnValue(false);
    expect(chiffrementDisponible()).toBe(false);
  });
  it("n'accepte le chiffrement des tests que hors de l'exécutable distribué", () => {
    systeme('linux');
    electron.safeStorage.isEncryptionAvailable.mockReturnValue(false);
    vi.stubEnv('CHIFFREMENT_FACTICE', '1');
    expect(chiffrementDisponible()).toBe(false);
    expect(electron.safeStorage.setUsePlainTextEncryption).not.toHaveBeenCalled();
    electron.app.isPackaged = false;
    expect(chiffrementDisponible()).toBe(true);
    expect(electron.safeStorage.setUsePlainTextEncryption).toHaveBeenCalledWith(true);
  });
});

describe('connexion', () => {
  const connexion = { identifiant: 'demo', motDePasse: 'secret' };

  it('est chiffrée, relue, puis oubliée', () => {
    expect(stockage.connexion()).toBeNull();
    stockage.memoriserConnexion(connexion);
    expect(readFileSync(fichier(), 'utf8')).not.toContain('secret');
    expect(stockage.connexion()).toEqual(connexion);
    stockage.memoriserConnexion(null);
    expect(stockage.connexion()).toBeNull();
    expect(readFileSync(fichier(), 'utf8')).not.toContain('connexion');
  });
  it("n'est ni gardée ni relue sans chiffrement", () => {
    stockage.memoriserConnexion(connexion);
    electron.safeStorage.isEncryptionAvailable.mockReturnValue(false);
    expect(stockage.connexion()).toBeNull();
    stockage.memoriserConnexion(connexion);
    expect(readFileSync(fichier(), 'utf8')).not.toContain('connexion');
  });
  it('est ignorée si elle vient d’un autre ordinateur', () => {
    enregistrer({ connexion: Buffer.from('autre').toString('base64') });
    expect(stockage.connexion()).toBeNull();
  });
});

describe('réglages', () => {
  it('complète ceux d’une version plus ancienne', () => {
    expect(stockage.reglages()).toEqual(REGLAGES_PAR_DEFAUT);
    enregistrer({ reglages: { saison: 2025, tarifs: { indemnite: 45 } } });
    expect(stockage.reglages()).toEqual({
      saison: 2025,
      tarifs: { indemnite: 45, deplacement: 10, nonJoue: 10 },
    });
  });
  it('garde les nouveaux', () => {
    const r = { saison: 2026, tarifs: { indemnite: 1, deplacement: 2, nonJoue: 3 } };
    stockage.definirReglages(r);
    expect(stockage.reglages()).toEqual(r);
  });
});

describe('comptes', () => {
  it('garde une signature par compte', () => {
    expect(stockage.signature('a')).toBeNull();
    stockage.definirSignature('a', 'image');
    expect(stockage.signature('a')).toBe('image');
    expect(stockage.signature('b')).toBeNull();
    stockage.definirSignature('a', null);
    expect(stockage.signature('a')).toBeNull();
  });
  it('refuse une signature sans chiffrement, mais permet de la retirer', () => {
    electron.safeStorage.isEncryptionAvailable.mockReturnValue(false);
    expect(() => stockage.definirSignature('a', 'image')).toThrow(
      "Le chiffrement n'est pas disponible sur cet ordinateur",
    );
    expect(() => stockage.definirSignature('a', null)).not.toThrow();
  });
  it('range les relevés du plus récent au plus ancien', () => {
    expect(stockage.releves('a')).toEqual([]);
    for (const id of ['1', '2', '3']) stockage.ajouterReleve('a', releve(id));
    stockage.retirerReleve('a', '2');
    expect(stockage.releves('a').map((r) => r.id)).toEqual(['3', '1']);
    expect(stockage.releves('b')).toEqual([]);
  });
});

it('met de côté un fichier abîmé au lieu de l’écraser', () => {
  writeFileSync(fichier(), '{ abîmé');
  expect(stockage.reglages()).toEqual(REGLAGES_PAR_DEFAUT);
  const [copie, ...autres] = readdirSync(electron.dossier);
  expect(autres).toEqual([]);
  expect(copie).toMatch(/^donnees\.json\.abime-\d+$/);
  expect(readFileSync(join(electron.dossier, copie), 'utf8')).toBe('{ abîmé');
});
