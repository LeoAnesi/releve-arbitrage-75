import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { DomSanitizer } from '@angular/platform-browser';

import { ChoixSignature } from './choix-signature';
import { Session } from './session';

export type ChoixApercu = 'signer' | 'sansSignature';

@Component({
  selector: 'app-apercu',
  imports: [ChoixSignature, MatButtonModule, MatDialogModule],
  template: `
    <h2 mat-dialog-title>Aperçu du relevé</h2>
    <mat-dialog-content>
      <iframe title="Aperçu du relevé" sandbox="" [srcdoc]="html"></iframe>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      @if (!signatureALOuverture) {
        <span class="doux">Pour signer, ajoute ta signature puis rouvre l'aperçu.</span>
        <app-choix-signature />
      }
      <button matButton mat-dialog-close>Annuler</button>
      <button matButton="outlined" mat-dialog-close="sansSignature">Enregistrer sans signer</button>
      @if (signatureALOuverture) {
        <button matButton="filled" mat-dialog-close="signer">Signer et enregistrer</button>
      }
    </mat-dialog-actions>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
    }
    mat-dialog-content {
      flex: 1;
      max-height: none;
      display: flex;
    }
    iframe {
      flex: 1;
      border: 1px solid var(--mat-sys-outline-variant);
      background: #fff;
    }
    .doux {
      margin-right: auto;
    }
  `,
})
export class Apercu {
  // Document produit par l'application, textes échappés, affiché dans un cadre sans script.
  protected readonly html = inject(DomSanitizer).bypassSecurityTrustHtml(
    inject<string>(MAT_DIALOG_DATA),
  );
  /** On ne propose de signer que si l'aperçu affiché montre la signature. */
  protected readonly signatureALOuverture = inject(Session).signature() !== null;
}
