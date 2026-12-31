import { type Mocked, vi } from 'vitest';

import {
  type Api,
  type Arbitre,
  type LigneRecap,
  REGLAGES_PAR_DEFAUT,
  type ReleveEnregistre,
} from '../../shared/types';

export const ARBITRE: Arbitre = { nom: 'MODELE ALIX', compte: '1234567', club: 'CLUB FICTIF' };

export const ligne = (id: string, plus: Partial<LigneRecap> = {}): LigneRecap => ({
  id,
  rencontre: `RENCONTRE ${id}`,
  competition: 'U18M',
  date: '2026-11-15',
  heure: '12:00',
  lieu: 'Gymnase Poliveau',
  statut: 'joue',
  dejaDeclare: false,
  montantManuel: null,
  ...plus,
});

export const releve = (id: string, plus: Partial<ReleveEnregistre> = {}): ReleveEnregistre => ({
  id,
  creeLe: '2026-12-31T10:00:00.000Z',
  periode: { debut: '2026-12-01', fin: '2026-12-31' },
  total: 50,
  matchs: ['1'],
  pdf: '/tmp/releve.pdf',
  ...plus,
});

/** Remplace le processus principal : chaque test y règle les réponses dont il a besoin. */
export const apiFactice: Mocked<Api> = {
  etat: vi.fn(),
  connecter: vi.fn(),
  reprendre: vi.fn(),
  deconnecter: vi.fn(),
  matchs: vi.fn(),
  enregistrerReglages: vi.fn(),
  signature: vi.fn(),
  definirSignature: vi.fn(),
  apercu: vi.fn(),
  enregistrer: vi.fn(),
  releves: vi.fn(),
  annulerReleve: vi.fn(),
  ouvrir: vi.fn(),
};

export function reinitialiserApi(): void {
  for (const f of Object.values(apiFactice)) f.mockReset();
  apiFactice.etat.mockResolvedValue({
    identifiant: null,
    chiffrementDisponible: true,
    reglages: REGLAGES_PAR_DEFAUT,
  });
  apiFactice.connecter.mockResolvedValue(ARBITRE);
  apiFactice.reprendre.mockResolvedValue(ARBITRE);
  apiFactice.matchs.mockResolvedValue([]);
  apiFactice.signature.mockResolvedValue(null);
  apiFactice.apercu.mockResolvedValue('<p>Document</p>');
  apiFactice.enregistrer.mockResolvedValue('r1');
  apiFactice.releves.mockResolvedValue([]);
}
