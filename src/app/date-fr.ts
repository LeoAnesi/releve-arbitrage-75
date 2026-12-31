import { Injectable } from '@angular/core';
import { NativeDateAdapter } from '@angular/material/core';

/** L'adaptateur natif lit les dates saisies à l'américaine ; celui-ci attend JJ/MM/AAAA. */
@Injectable()
export class DateFr extends NativeDateAdapter {
  override parse(valeur: unknown): Date | null {
    if (typeof valeur !== 'string' || !valeur.trim()) return null;
    const m = /^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{4})$/.exec(valeur.trim());
    if (!m) return this.invalid();
    const [j, mois, a] = m.slice(1).map(Number);
    const d = new Date(a, mois - 1, j);

    return d.getMonth() === mois - 1 && d.getDate() === j ? d : this.invalid();
  }

  override getFirstDayOfWeek(): number {
    return 1;
  }
}
