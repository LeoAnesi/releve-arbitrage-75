import { TestBed } from '@angular/core/testing';
import { render, screen, waitFor } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ChoixSignature } from '../../src/app/choix-signature';
import { EcranReglages } from '../../src/app/reglages';
import { EcranReleves } from '../../src/app/releves';
import { Session } from '../../src/app/session';
import { apiFactice, releve } from './api-factice';

const session = () => TestBed.inject(Session);
const cliquer = (name: string) => userEvent.click(screen.getByRole('button', { name }));

/** Session déjà remplie à l'ouverture de l'écran. */
function avecSession(preparer: (s: Session) => void) {
  const useValue = new Session();
  preparer(useValue);

  return { providers: [{ provide: Session, useValue }] };
}

describe('session', () => {
  it('n’exécute qu’une action à la fois', async () => {
    const s = session();
    let finir = () => {};
    const premiere = s.executer('Lecture…', () => new Promise<void>((r) => (finir = r)));
    expect(s.occupe()).toBe(true);
    expect(s.message()).toEqual({ texte: 'Lecture…', erreur: false });
    expect(await s.executer('Autre', async () => {})).toBe(false);
    finir();
    expect(await premiere).toBe(true);
    expect(s.occupe()).toBe(false);
    expect(s.message()).toBeNull();
  });
  it('affiche aussi une erreur qui n’en est pas une', async () => {
    expect(await session().executer('', () => Promise.reject('panne'))).toBe(false);
    expect(session().message()).toEqual({ texte: 'panne', erreur: true });
  });
  it('suit la saison des réglages, sinon celle du jour', () => {
    const { reglages, saison } = session();
    expect(saison()).toBeGreaterThan(2020);
    reglages.update((r) => ({ ...r, saison: 2019 }));
    expect(saison()).toBe(2019);
  });
});

describe('réglages', () => {
  it('enregistre les tarifs et la saison', async () => {
    await render(EcranReglages);
    const champ = screen.getByLabelText("Indemnité d'arbitrage");
    await userEvent.clear(champ);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled());
    await userEvent.type(champ, '45');
    await cliquer('Enregistrer');
    const attendu = { saison: null, tarifs: { indemnite: 45, deplacement: 10, nonJoue: 10 } };
    expect(apiFactice.enregistrerReglages).toHaveBeenCalledWith(attendu);
    expect(session().reglages()).toEqual(attendu);
    expect(session().message()?.texte).toBe('Réglages enregistrés.');
  });
  it.each(["Indemnité d'arbitrage", 'Déplacement', 'Match non joué'])(
    'refuse un montant négatif : %s',
    async (nom) => {
      const { fixture } = await render(EcranReglages);
      await userEvent.clear(screen.getByLabelText(nom));
      await userEvent.type(screen.getByLabelText(nom), '-1');
      fixture.componentInstance['enregistrer']();
      expect(apiFactice.enregistrerReglages).not.toHaveBeenCalled();
    },
  );
  it('garde la saison choisie', async () => {
    await render(
      EcranReglages,
      avecSession((s) => s.reglages.update((r) => ({ ...r, saison: 2026 }))),
    );
    await cliquer('Enregistrer');
    expect(apiFactice.enregistrerReglages.mock.calls[0][0].saison).toBe(2026);
  });
  it('supprime la signature', async () => {
    await render(
      EcranReglages,
      avecSession((s) => s.signature.set('data:image/png;base64,AA')),
    );
    expect(screen.getByAltText('Ta signature')).toBeInTheDocument();
    await cliquer('Supprimer');
    expect(apiFactice.definirSignature).toHaveBeenCalledWith(null);
    await waitFor(() => expect(screen.queryByAltText('Ta signature')).toBeNull());
  });
});

describe('relevés enregistrés', () => {
  it('ouvre et annule un relevé après confirmation', async () => {
    apiFactice.releves.mockResolvedValue([releve('r1', { matchs: ['1', '2'] })]);
    await render(EcranReleves);
    expect(await screen.findByText('Décembre 2026')).toBeInTheDocument();
    expect(screen.getByText(/2 matchs/)).toBeInTheDocument();
    await cliquer('Voir le fichier');
    expect(apiFactice.ouvrir).toHaveBeenCalledWith('r1');

    await cliquer('Annuler ce relevé');
    await cliquer('Garder');
    await cliquer('Annuler ce relevé');
    expect(apiFactice.annulerReleve).not.toHaveBeenCalled();
    apiFactice.releves.mockResolvedValue([]);
    await cliquer("Confirmer l'annulation");
    expect(apiFactice.annulerReleve).toHaveBeenCalledWith('r1');
    expect(await screen.findByText(/^Aucun relevé enregistré/)).toBeInTheDocument();
  });
  it('accorde le nombre de matchs', async () => {
    apiFactice.releves.mockResolvedValue([releve('r1')]);
    await render(EcranReleves);
    expect(await screen.findByText(/, 1 match$/)).toBeInTheDocument();
  });
});

describe('choix de la signature', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  /** jsdom ne dessine pas : la toile renvoie une image de 40 × 20, blanche avec un trait `encre`. */
  async function choisir(encre: number, taille = { width: 40, height: 20 }) {
    const contexte = {
      drawImage: vi.fn(),
      putImageData: vi.fn(),
      getImageData(_x: number, _y: number, width: number, height: number) {
        const data = new Uint8ClampedArray(width * height * 4).fill(255);
        for (let x = 10; x < 30; x++) data.set([encre, encre, encre], (8 * width + x) * 4);

        return { data, width, height };
      },
    };
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue(taille));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () => contexte as unknown as RenderingContext,
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,AA');
    await deposer();

    return contexte;
  }
  async function deposer() {
    const { container } = await render(ChoixSignature);
    const champ = container.querySelector('input');
    if (champ) await userEvent.upload(champ, new File(['x'], 's.png', { type: 'image/png' }));
    await waitFor(() => expect(session().occupe()).toBe(false));
  }

  it('recadre l’image et l’enregistre', async () => {
    const { putImageData } = await choisir(0);
    expect(putImageData).toHaveBeenCalledWith(expect.anything(), -10, -8);
    expect(apiFactice.definirSignature).toHaveBeenCalledWith('data:image/png;base64,AA');
    expect(session().signature()).toBe('data:image/png;base64,AA');
    expect(await screen.findByRole('button', { name: 'Changer de signature' })).toBeEnabled();
  });
  it('réduit une grande photo', async () => {
    const { drawImage } = await choisir(0, { width: 4000, height: 2000 });
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1000, 500);
  });
  it('refuse une image vide', async () => {
    await choisir(255);
    expect(session().message()?.texte).toBe("Aucune signature n'a été trouvée dans cette image.");
    expect(apiFactice.definirSignature).not.toHaveBeenCalled();
  });
  it('refuse un fichier illisible', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error()));
    await deposer();
    expect(session().message()?.texte).toMatch(/^Cette image est illisible/);
  });
  it('ouvre le choix de fichier et accepte un abandon', async () => {
    const { container } = await render(ChoixSignature);
    const ouverture = vi.spyOn(HTMLInputElement.prototype, 'click').mockReturnValue();
    await cliquer('Ajouter ma signature');
    expect(ouverture).toHaveBeenCalledOnce();
    container.querySelector('input')?.dispatchEvent(new Event('change'));
    expect(session().message()).toBeNull();
  });
});
