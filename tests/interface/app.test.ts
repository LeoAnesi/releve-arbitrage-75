import { render, screen, waitFor } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';

import { REGLAGES_PAR_DEFAUT } from '../../shared/types';
import { App } from '../../src/app/app';
import { FOURNISSEURS } from '../../src/app/fournisseurs';
import { apiFactice, ARBITRE } from './api-factice';

const ouvrir = () => render(App, { providers: FOURNISSEURS });
const seConnecter = () => screen.findByRole('button', { name: 'Se connecter' });

it('connecte l’arbitre, puis le déconnecte', async () => {
  await ouvrir();
  const bouton = await seConnecter();
  expect(bouton).toBeDisabled();
  await userEvent.type(screen.getByLabelText('Identifiant'), ' demo ');
  await userEvent.type(screen.getByLabelText('Mot de passe'), 'secret');
  await userEvent.click(screen.getByRole('checkbox', { name: /Rester connecté/ }));
  await userEvent.click(bouton);

  expect(await screen.findByText('MODELE ALIX', { exact: false })).toHaveTextContent(
    /^MODELE ALIX, CLUB FICTIF$/,
  );
  expect(apiFactice.connecter).toHaveBeenCalledWith({
    identifiant: 'demo',
    motDePasse: 'secret',
    memoriser: true,
  });

  const deconnexion = screen.getByRole('button', { name: 'Se déconnecter' });
  await waitFor(() => expect(deconnexion).toBeEnabled());
  await userEvent.click(deconnexion);
  await seConnecter();
  expect(apiFactice.deconnecter).toHaveBeenCalledOnce();
  expect(screen.getByLabelText('Identifiant')).toHaveValue('');
  expect(screen.getByLabelText('Mot de passe')).toHaveValue('');
});

it('se reconnecte seule quand l’identifiant est mémorisé', async () => {
  apiFactice.etat.mockResolvedValue({
    identifiant: 'demo',
    chiffrementDisponible: true,
    reglages: REGLAGES_PAR_DEFAUT,
  });
  apiFactice.reprendre.mockResolvedValue({ ...ARBITRE, club: '' });
  await ouvrir();
  expect(await screen.findByText('MODELE ALIX')).toHaveTextContent(/^MODELE ALIX$/);
  expect(apiFactice.connecter).not.toHaveBeenCalled();
});

it('explique un échec et laisse réessayer', async () => {
  apiFactice.etat.mockResolvedValue({
    identifiant: 'demo',
    chiffrementDisponible: false,
    reglages: REGLAGES_PAR_DEFAUT,
  });
  apiFactice.reprendre.mockRejectedValue(new Error('IHand ne répond pas.'));
  await ouvrir();
  await seConnecter();
  expect(screen.getByRole('status')).toHaveTextContent('IHand ne répond pas.');
  expect(screen.getByLabelText('Identifiant')).toHaveValue('demo');
  // Sans chiffrement, on ne propose pas de garder le mot de passe.
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
});
