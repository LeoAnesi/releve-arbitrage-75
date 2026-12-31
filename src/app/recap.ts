import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { firstValueFrom } from 'rxjs';

import { exiger } from '../../shared/exiger';
import { calculerMontants, lignesDuReleve, total } from '../../shared/montants';
import { periodePour, type Raccourci, versIso } from '../../shared/periode';
import type { DemandeReleve, LigneRecap, Periode, Statut } from '../../shared/types';
import { Apercu, type ChoixApercu } from './apercu';
import { api, Session } from './session';

const versDate = (iso: string) => new Date(`${iso}T00:00:00`);
const estDate = (d: Date | null): d is Date => d !== null && !isNaN(d.getTime());

@Component({
  selector: 'app-recap',
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatDatepickerModule,
    MatFormFieldModule,
  ],
  templateUrl: './recap.html',
  styleUrl: './recap.scss',
})
export class EcranRecap {
  protected readonly session = inject(Session);
  private readonly dialogue = inject(MatDialog);

  protected readonly raccourci = signal<Raccourci | 'libre'>('saison');
  protected readonly debut = signal<Date | null>(null);
  protected readonly fin = signal<Date | null>(null);
  /** Période choisie ; null si les dates ne sont pas utilisables. */
  protected readonly periode = computed<Periode | null>(() => {
    const [d, f] = [this.debut(), this.fin()];

    return estDate(d) && estDate(f) && d <= f ? { debut: versIso(d), fin: versIso(f) } : null;
  });

  /** Période des matchs affichés : elle ne suit pas les dates modifiées ensuite. */
  protected readonly periodeLue = signal<Periode | null>(null);
  protected readonly lignes = signal<LigneRecap[]>([]);
  protected readonly montants = computed(() =>
    calculerMontants(this.lignes(), this.session.reglages().tarifs),
  );
  protected readonly aDeclarer = computed(() =>
    lignesDuReleve(this.lignes(), this.session.reglages().tarifs),
  );
  protected readonly total = computed(() => total(this.aDeclarer()));
  protected readonly resume = computed(() => {
    const n = this.aDeclarer().length;
    const nonJoues = this.aDeclarer().filter((l) => !l.joue).length;
    const matchs = `${n} ${n > 1 ? 'matchs' : 'match'} à déclarer`;

    return nonJoues ? `${matchs}, dont ${nonJoues} non ${nonJoues > 1 ? 'joués' : 'joué'}` : matchs;
  });
  protected readonly alerteLieu = computed(() => {
    const n = this.aDeclarer().filter((l) => !l.lieu.trim()).length;

    return n ? `, dont ${n} sans lieu : vérifie aussi leur déplacement` : '';
  });
  protected readonly declares = computed(() => this.lignes().filter((l) => l.dejaDeclare).length);

  constructor() {
    this.choisir('saison');
  }

  protected choisir(raccourci: Raccourci | 'libre'): void {
    this.raccourci.set(raccourci);
    if (raccourci === 'libre') return;
    const p = periodePour(raccourci, new Date(), this.session.saison());
    this.debut.set(versDate(p.debut));
    this.fin.set(versDate(p.fin));
    void this.recuperer();
  }

  protected async recuperer(): Promise<void> {
    const periode = this.periode();
    if (!periode) return;
    await this.session.executer('Lecture des matchs et des gymnases sur IHand…', async () => {
      this.lignes.set([]);
      this.periodeLue.set(null);
      this.lignes.set(await api.matchs(periode));
      this.periodeLue.set(periode);
    });
  }

  protected modifier(id: string, changement: Partial<LigneRecap>): void {
    this.lignes.update((lignes) => lignes.map((l) => (l.id === id ? { ...l, ...changement } : l)));
  }

  /** Un montant saisi valait pour l'ancien statut : on revient au montant calculé. */
  protected modifierStatut(id: string, statut: Statut): void {
    this.modifier(id, { statut, montantManuel: null });
  }

  /** Un champ vidé redonne le montant calculé. */
  protected modifierMontant(id: string, champ: HTMLInputElement): void {
    const n = champ.valueAsNumber;
    this.modifier(id, { montantManuel: Number.isFinite(n) && n >= 0 ? n : null });
    champ.value = String(this.montants().get(id));
  }

  protected async voirApercu(): Promise<void> {
    const periode = exiger(this.periodeLue(), "Récupère d'abord les matchs.");
    const demande: DemandeReleve = { lignes: this.aDeclarer(), periode };
    let html = '';
    const pret = await this.session.executer('Préparation du document…', async () => {
      html = await api.apercu(demande);
    });
    if (!pret) return;
    const ref = this.dialogue.open<Apercu, string, ChoixApercu>(Apercu, {
      data: html,
      width: '900px',
      maxWidth: '95vw',
      height: '92vh',
    });
    const choix = await firstValueFrom(ref.afterClosed());
    if (!choix) return;
    await this.session.executer('Enregistrement…', async () => {
      const id = await api.enregistrer({ ...demande, signer: choix === 'signer' });
      if (!id) return;
      const declares = new Set(demande.lignes.map((l) => l.id));
      this.lignes.update((lignes) =>
        lignes.map((l) => (declares.has(l.id) ? { ...l, dejaDeclare: true, statut: 'ignore' } : l)),
      );
      this.session.versionReleves.update((v) => v + 1);
      this.session.dire(
        'Relevé enregistré en PDF et en Excel. Ses matchs sont maintenant marqués comme déclarés.',
      );
      await api.ouvrir(id);
    });
  }
}
