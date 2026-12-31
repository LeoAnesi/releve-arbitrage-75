import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

import { saisonDe } from '../../shared/periode';
import type { Tarifs } from '../../shared/types';
import { ChoixSignature } from './choix-signature';
import { api, Session } from './session';

const estMontant = (n: number | null): n is number => n !== null && n >= 0;

@Component({
  selector: 'app-reglages',
  imports: [
    ChoixSignature,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
  ],
  template: `
    <section>
      <h2>Saison et tarifs</h2>
      <form (ngSubmit)="enregistrer()">
        <mat-form-field>
          <mat-label>Saison</mat-label>
          <mat-select name="saison" [(ngModel)]="saison">
            <mat-option value="auto">Automatique ({{ courante }}/{{ courante + 1 }})</mat-option>
            @for (s of [courante - 1, courante, courante + 1]; track s) {
              <mat-option [value]="s">{{ s }}/{{ s + 1 }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        <mat-form-field>
          <mat-label>Indemnité d'arbitrage</mat-label>
          <input matInput name="indemnite" type="number" min="0" [(ngModel)]="indemnite" />
          <span matTextSuffix>&nbsp;€</span>
        </mat-form-field>
        <mat-form-field>
          <mat-label>Déplacement</mat-label>
          <input matInput name="deplacement" type="number" min="0" [(ngModel)]="deplacement" />
          <span matTextSuffix>&nbsp;€</span>
        </mat-form-field>
        <mat-form-field>
          <mat-label>Match non joué</mat-label>
          <input matInput name="nonJoue" type="number" min="0" [(ngModel)]="nonJoue" />
          <span matTextSuffix>&nbsp;€</span>
        </mat-form-field>
        <button matButton="filled" [disabled]="session.occupe() || !tarifs()">Enregistrer</button>
      </form>
      <p class="doux">IHand ne donne ici que les matchs de la saison en cours.</p>
    </section>
    <section>
      <h2>Signature</h2>
      @if (session.signature(); as image) {
        <img [src]="image" alt="Ta signature" />
      }
      <p class="doux">
        Une photo ou un scan sur papier blanc suffit : le fond est retiré. L'image reste sur cet
        ordinateur, chiffrée par le système.
      </p>
      <div class="actions">
        <app-choix-signature />
        @if (session.signature()) {
          <button matButton (click)="supprimer()" [disabled]="session.occupe()">Supprimer</button>
        }
      </div>
    </section>
  `,
  styles: `
    :host {
      display: block;
      padding: 20px 24px;
      max-width: 900px;
    }
    section {
      margin-bottom: 32px;
    }
    h2 {
      font: var(--mat-sys-title-medium);
      margin: 0 0 12px;
    }
    form,
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: baseline;
    }
    img {
      max-height: 100px;
      max-width: 320px;
      padding: 12px;
      background: #fff;
      border: 1px solid var(--mat-sys-outline-variant);
    }
  `,
})
export class EcranReglages {
  protected readonly session = inject(Session);
  protected readonly courante = saisonDe(new Date());
  protected readonly saison = signal<number | 'auto'>(this.session.reglages().saison ?? 'auto');
  protected readonly indemnite = signal<number | null>(this.session.reglages().tarifs.indemnite);
  protected readonly deplacement = signal<number | null>(
    this.session.reglages().tarifs.deplacement,
  );
  protected readonly nonJoue = signal<number | null>(this.session.reglages().tarifs.nonJoue);
  /** Tarifs saisis ; null si l'un d'eux manque ou est négatif. */
  protected readonly tarifs = computed<Tarifs | null>(() => {
    const [indemnite, deplacement, nonJoue] = [
      this.indemnite(),
      this.deplacement(),
      this.nonJoue(),
    ];

    return estMontant(indemnite) && estMontant(deplacement) && estMontant(nonJoue)
      ? { indemnite, deplacement, nonJoue }
      : null;
  });

  protected enregistrer(): void {
    const tarifs = this.tarifs();
    if (!tarifs) return;
    void this.session.executer('', async () => {
      const saison = this.saison();
      const reglages = { saison: saison === 'auto' ? null : saison, tarifs };
      await api.enregistrerReglages(reglages);
      this.session.reglages.set(reglages);
      this.session.dire('Réglages enregistrés.');
    });
  }

  protected supprimer(): void {
    void this.session.executer('', async () => {
      await api.definirSignature(null);
      this.session.signature.set(null);
      this.session.dire('Signature supprimée.');
    });
  }
}
