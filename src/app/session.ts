import { computed, Injectable, signal } from '@angular/core';

import { saisonDe } from '../../shared/periode';
import { type Api, type Arbitre, type Reglages, REGLAGES_PAR_DEFAUT } from '../../shared/types';

declare global {
  interface Window {
    api: Api;
  }
}

export const api = window.api;

/** État partagé par les écrans, et exécution des actions avec leur message. */
@Injectable({ providedIn: 'root' })
export class Session {
  readonly arbitre = signal<Arbitre | null>(null);
  readonly reglages = signal<Reglages>(REGLAGES_PAR_DEFAUT);
  readonly chiffrement = signal(true);
  readonly signature = signal<string | null>(null);
  readonly saison = computed(() => this.reglages().saison ?? saisonDe(new Date()));
  /** Change quand un relevé est enregistré ou annulé. */
  readonly versionReleves = signal(0);

  readonly occupe = signal(false);
  readonly message = signal<{ texte: string; erreur: boolean } | null>(null);

  dire(texte: string): void {
    this.message.set({ texte, erreur: false });
  }

  async executer(texte: string, action: () => Promise<void>): Promise<boolean> {
    if (this.occupe()) return false;
    this.occupe.set(true);
    this.message.set(texte ? { texte, erreur: false } : null);
    try {
      await action();
      if (this.message()?.texte === texte) this.message.set(null);

      return true;
    } catch (e) {
      this.message.set({ texte: e instanceof Error ? e.message : String(e), erreur: true });

      return false;
    } finally {
      this.occupe.set(false);
    }
  }

  /** À appeler hors de `executer` : l'écran affiché lance aussitôt sa propre lecture. */
  async ouvrirCompte(arbitre: Arbitre): Promise<void> {
    this.signature.set(await api.signature());
    this.arbitre.set(arbitre);
  }
}
