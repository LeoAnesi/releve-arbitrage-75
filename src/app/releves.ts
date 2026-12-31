import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, effect, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

import { libellePeriode } from '../../shared/periode';
import type { ReleveEnregistre } from '../../shared/types';
import { api, Session } from './session';

@Component({
  selector: 'app-releves',
  imports: [CurrencyPipe, DatePipe, MatButtonModule],
  template: `
    @for (r of releves(); track r.id) {
      <article>
        <div>
          <strong>{{ libelle(r.periode) }}</strong><br />
          <span class="doux">
            Enregistré le {{ r.creeLe | date: 'dd/MM/yyyy à HH:mm' }}, {{ r.matchs.length }}
            {{ r.matchs.length > 1 ? 'matchs' : 'match' }}
          </span>
        </div>
        <span>{{ r.total | currency: 'EUR' }}</span>
        <button matButton (click)="ouvrir(r.id)">Voir le fichier</button>
        @if (aConfirmer() === r.id) {
          <button matButton (click)="aConfirmer.set(null)">Garder</button>
          <button matButton="filled" (click)="annuler(r.id)">Confirmer l'annulation</button>
        } @else {
          <button matButton (click)="aConfirmer.set(r.id)">Annuler ce relevé</button>
        }
      </article>
    } @empty {
      <p>Aucun relevé enregistré pour l'instant.</p>
    }
    @if (releves().length) {
      <p class="doux">
        Annuler un relevé permet de déclarer à nouveau ses matchs. Les fichiers restent sur
        l'ordinateur.
      </p>
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 20px 24px;
      max-width: 900px;
    }
    article {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 0;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    article > div {
      flex: 1;
    }
  `,
})
export class EcranReleves {
  private readonly session = inject(Session);
  protected readonly releves = signal<ReleveEnregistre[]>([]);
  protected readonly aConfirmer = signal<string | null>(null);
  protected readonly libelle = libellePeriode;

  constructor() {
    effect(() => {
      this.session.versionReleves();
      void api.releves().then((r) => this.releves.set(r));
    });
  }

  protected ouvrir(id: string): void {
    void this.session.executer('', () => api.ouvrir(id));
  }

  protected annuler(id: string): void {
    void this.session.executer('', async () => {
      await api.annulerReleve(id);
      this.aConfirmer.set(null);
      this.session.versionReleves.update((v) => v + 1);
      this.session.dire('Relevé annulé. Récupère à nouveau les matchs pour les déclarer.');
    });
  }
}
