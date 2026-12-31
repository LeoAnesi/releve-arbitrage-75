import { fireEvent, render, screen, waitFor, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import type { LigneRecap } from '../../shared/types';
import { FOURNISSEURS } from '../../src/app/fournisseurs';
import { EcranRecap } from '../../src/app/recap';
import { Session } from '../../src/app/session';
import { apiFactice, ligne } from './api-factice';

async function ouvrir(...lignes: LigneRecap[]) {
  apiFactice.matchs.mockResolvedValue(lignes);
  const vue = await render(EcranRecap, { providers: FOURNISSEURS });
  await screen.findByText(/arbitrés? du/);

  return vue.fixture.debugElement.injector.get(Session);
}
const montants = () =>
  screen.getAllByLabelText('Montant').map((c) => (c as HTMLInputElement).valueAsNumber);
const apercu = async () => {
  await userEvent.click(screen.getByRole('button', { name: "Voir l'aperçu" }));

  return within(await screen.findByRole('dialog'));
};
const statut = (id: string) => screen.getByLabelText(`Statut de RENCONTRE ${id}`);
const pied = () => screen.getByText(/à déclarer/);

describe('période', () => {
  it('lit la saison à l’ouverture, puis la période choisie', async () => {
    await ouvrir();
    expect(screen.getByText(/^Aucun match arbitré du 01\/09\/\d{4}/)).toBeInTheDocument();
    await userEvent.click(screen.getByText('Personnalisée'));
    expect(apiFactice.matchs).toHaveBeenCalledOnce();
    fireEvent.input(screen.getByLabelText('Début'), { target: { value: '01/10/2026' } });
    fireEvent.input(screen.getByLabelText('Fin'), { target: { value: '31/10/2026' } });
    await userEvent.click(screen.getByRole('button', { name: 'Récupérer les matchs' }));
    expect(apiFactice.matchs).toHaveBeenLastCalledWith({ debut: '2026-10-01', fin: '2026-10-31' });
  });
  it.each([
    ['31/02/2026', '31/10/2026'],
    ['01/10/2026', 'demain'],
    ['02/10/2026', '01/10/2026'],
    ['', '01/10/2026'],
  ])('refuse du « %s » au « %s »', async (debut, fin) => {
    const { fixture } = await render(EcranRecap, { providers: FOURNISSEURS });
    await screen.findByText(/^Aucun match/);
    fireEvent.input(screen.getByLabelText('Début'), { target: { value: debut } });
    fireEvent.input(screen.getByLabelText('Fin'), { target: { value: fin } });
    await fixture.whenStable();
    expect(screen.getByRole('button', { name: 'Récupérer les matchs' })).toBeDisabled();
    await fixture.componentInstance['recuperer']();
    expect(apiFactice.matchs).toHaveBeenCalledOnce();
  });
});

describe('lignes', () => {
  it('recalcule les montants quand un statut change', async () => {
    await ouvrir(ligne('1'), ligne('2', { heure: '14:00' }));
    expect(montants()).toEqual([50, 40]);
    expect(pied()).toHaveTextContent(/^2 matchs à déclarer$/);
    await userEvent.selectOptions(statut('1'), 'nonJoue');
    expect(montants()).toEqual([10, 40]);
    expect(pied()).toHaveTextContent(/^2 matchs à déclarer, dont 1 non joué$/);
    await userEvent.selectOptions(statut('2'), 'nonJoue');
    expect(pied()).toHaveTextContent(/^2 matchs à déclarer, dont 2 non joués$/);
    await userEvent.selectOptions(statut('1'), 'ignore');
    expect(pied()).toHaveTextContent(/^1 match à déclarer, dont 1 non joué$/);
  });
  it('garde un montant saisi et recalcule un champ vidé', async () => {
    await ouvrir(ligne('1'));
    const champ = screen.getByLabelText('Montant');
    fireEvent.change(champ, { target: { value: '25' } });
    await waitFor(() => expect(screen.getByText(/^Total/)).toHaveTextContent('25,00'));
    fireEvent.change(champ, { target: { value: '-3' } });
    expect(champ).toHaveValue(50);
    fireEvent.change(champ, { target: { value: '' } });
    expect(champ).toHaveValue(50);
  });
  it('signale un lieu manquant et corrige les textes', async () => {
    await ouvrir(ligne('1', { lieu: '' }));
    expect(pied()).toHaveTextContent(
      /^1 match à déclarer, dont 1 sans lieu : vérifie aussi leur déplacement$/,
    );
    fireEvent.change(screen.getByLabelText('Lieu'), { target: { value: 'Gymnase Reuilly' } });
    fireEvent.change(screen.getByLabelText('Rencontre'), { target: { value: 'A - B' } });
    fireEvent.change(screen.getByLabelText('Compétition'), { target: { value: 'U15F' } });
    await waitFor(() => expect(pied()).toHaveTextContent(/^1 match à déclarer$/));
    await apercu();
    expect(apiFactice.apercu.mock.calls[0][0].lignes[0]).toMatchObject({
      rencontre: 'A - B',
      competition: 'U15F',
      lieu: 'Gymnase Reuilly',
    });
  });
  it.each([
    [1, '1 match a déjà été déclaré et ne le sera pas à nouveau'],
    [2, '2 matchs ont déjà été déclarés et ne le seront pas à nouveau'],
  ])('compte %i match(s) déjà déclaré(s)', async (n, texte) => {
    const declares = Array.from({ length: n }, (_, i) =>
      ligne(String(i), { dejaDeclare: true, statut: 'ignore' }),
    );
    await ouvrir(...declares);
    expect(screen.getByText(new RegExp(texte))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "Voir l'aperçu" })).toBeDisabled();
  });
});

describe('enregistrement', () => {
  let session: Session;
  beforeEach(async () => {
    session = await ouvrir(ligne('1'), ligne('2', { statut: 'ignore' }));
  });

  it('signe, enregistre, puis marque les matchs comme déclarés', async () => {
    session.signature.set('data:image/png;base64,AA');
    const dialogue = await apercu();
    expect(dialogue.getByTitle('Aperçu du relevé')).toHaveAttribute('srcdoc', '<p>Document</p>');
    await userEvent.click(dialogue.getByRole('button', { name: 'Signer et enregistrer' }));
    await waitFor(() => expect(apiFactice.ouvrir).toHaveBeenCalledWith('r1'));
    expect(apiFactice.enregistrer.mock.calls[0][0]).toMatchObject({
      signer: true,
      lignes: [{ id: '1', montant: 50 }],
    });
    expect(screen.getAllByText('Déjà déclaré')).toHaveLength(1);
    expect(session.versionReleves()).toBe(1);
    expect(session.message()?.texte).toMatch(/^Relevé enregistré en PDF et en Excel/);
  });
  it('ne propose pas de signer sans signature', async () => {
    const dialogue = await apercu();
    expect(dialogue.queryByRole('button', { name: 'Signer et enregistrer' })).toBeNull();
    expect(dialogue.getByRole('button', { name: 'Ajouter ma signature' })).toBeInTheDocument();
    apiFactice.enregistrer.mockResolvedValue(null);
    await userEvent.click(dialogue.getByRole('button', { name: 'Enregistrer sans signer' }));
    await waitFor(() => expect(apiFactice.enregistrer).toHaveBeenCalledOnce());
    expect(apiFactice.enregistrer.mock.calls[0][0].signer).toBe(false);
    // Choix du fichier abandonné : rien n'est déclaré.
    expect(screen.queryByText('Déjà déclaré')).toBeNull();
    expect(apiFactice.ouvrir).not.toHaveBeenCalled();
  });
  it('n’enregistre rien si l’aperçu est fermé ou impossible', async () => {
    const dialogue = await apercu();
    await userEvent.click(dialogue.getByRole('button', { name: 'Annuler' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    apiFactice.apercu.mockRejectedValue(new Error('Montant invalide'));
    await userEvent.click(screen.getByRole('button', { name: "Voir l'aperçu" }));
    await waitFor(() =>
      expect(session.message()).toEqual({ texte: 'Montant invalide', erreur: true }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(apiFactice.enregistrer).not.toHaveBeenCalled();
  });
});
