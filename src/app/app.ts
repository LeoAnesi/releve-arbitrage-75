import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTabsModule } from '@angular/material/tabs';

import type { Arbitre } from '../../shared/types';
import { EcranRecap } from './recap';
import { EcranReglages } from './reglages';
import { EcranReleves } from './releves';
import { api, Session } from './session';

@Component({
  selector: 'app-root',
  imports: [
    FormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    MatTabsModule,
    EcranRecap,
    EcranReleves,
    EcranReglages,
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly session = inject(Session);
  protected readonly pret = signal(false);
  protected readonly identifiant = signal('');
  protected readonly motDePasse = signal('');
  protected readonly memoriser = signal(false);

  constructor() {
    void this.demarrer();
  }

  private async demarrer(): Promise<void> {
    const etat = await api.etat();
    this.session.reglages.set(etat.reglages);
    this.session.chiffrement.set(etat.chiffrementDisponible);
    if (etat.identifiant) {
      this.identifiant.set(etat.identifiant);
      this.memoriser.set(true);
      await this.ouvrir('Reconnexion à IHand…', () => api.reprendre());
    }
    this.pret.set(true);
  }

  protected connecter(): void {
    void this.ouvrir('Connexion à IHand…', async () => {
      const arbitre = await api.connecter({
        identifiant: this.identifiant().trim(),
        motDePasse: this.motDePasse(),
        memoriser: this.memoriser(),
      });
      this.motDePasse.set('');

      return arbitre;
    });
  }

  private async ouvrir(texte: string, connexion: () => Promise<Arbitre | null>): Promise<void> {
    let arbitre: Arbitre | null = null;
    await this.session.executer(texte, async () => void (arbitre = await connexion()));
    if (arbitre) await this.session.ouvrirCompte(arbitre);
  }

  protected deconnecter(): void {
    void this.session.executer('Déconnexion…', async () => {
      await api.deconnecter();
      this.session.arbitre.set(null);
      this.session.signature.set(null);
      this.identifiant.set('');
      this.memoriser.set(false);
    });
  }
}
