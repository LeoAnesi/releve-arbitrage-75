import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

import { exiger } from '../../shared/exiger';
import { api, Session } from './session';
import { detourer } from './signature-image';

const LARGEUR_MAX = 1000;

async function versPng(fichier: File): Promise<string> {
  const image = await createImageBitmap(fichier).catch(() => {
    throw new Error('Cette image est illisible. Choisis un fichier PNG ou JPG.');
  });
  const echelle = Math.min(1, LARGEUR_MAX / image.width, LARGEUR_MAX / image.height);
  const toile = document.createElement('canvas');
  toile.width = Math.max(1, Math.round(image.width * echelle));
  toile.height = Math.max(1, Math.round(image.height * echelle));
  const ctx = exiger(
    toile.getContext('2d', { willReadFrequently: true }),
    "L'image n'a pas pu être préparée.",
  );
  ctx.drawImage(image, 0, 0, toile.width, toile.height);
  const pixels = ctx.getImageData(0, 0, toile.width, toile.height);
  const cadre = detourer(pixels);
  if (!cadre) throw new Error("Aucune signature n'a été trouvée dans cette image.");
  toile.width = cadre.w;
  toile.height = cadre.h;
  ctx.putImageData(pixels, -cadre.x, -cadre.y);

  return toile.toDataURL('image/png');
}

@Component({
  selector: 'app-choix-signature',
  imports: [MatButtonModule],
  template: `
    <input #fichier type="file" accept="image/png,image/jpeg" hidden (change)="choisir(fichier)" />
    <button
      type="button"
      matButton="outlined"
      (click)="fichier.click()"
      [disabled]="session.occupe()"
    >
      {{ session.signature() ? 'Changer de signature' : 'Ajouter ma signature' }}
    </button>
  `,
})
export class ChoixSignature {
  protected readonly session = inject(Session);

  protected async choisir(champ: HTMLInputElement): Promise<void> {
    const fichier = champ.files?.[0];
    champ.value = '';
    if (!fichier) return;
    await this.session.executer("Préparation de l'image…", async () => {
      const png = await versPng(fichier);
      await api.definirSignature(png);
      this.session.signature.set(png);
      this.session.dire('Signature enregistrée sur cet ordinateur.');
    });
  }
}
