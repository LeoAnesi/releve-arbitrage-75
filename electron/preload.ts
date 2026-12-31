import { contextBridge, ipcRenderer } from 'electron';

import type { Api } from '../shared/types';

const NOMS: Record<keyof Api, true> = {
  etat: true,
  connecter: true,
  reprendre: true,
  deconnecter: true,
  matchs: true,
  enregistrerReglages: true,
  signature: true,
  definirSignature: true,
  apercu: true,
  enregistrer: true,
  releves: true,
  annulerReleve: true,
  ouvrir: true,
};

const appeler = (nom: string) => async (argument?: unknown) => {
  const r = (await ipcRenderer.invoke(nom, argument)) as { valeur?: unknown; erreur?: string };
  if (r.erreur) throw new Error(r.erreur);

  return r.valeur;
};

contextBridge.exposeInMainWorld(
  'api',
  Object.fromEntries(Object.keys(NOMS).map((n) => [n, appeler(n)])),
);
