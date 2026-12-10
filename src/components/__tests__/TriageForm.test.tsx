import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { TriageForm } from '../TriageForm';

const mocks = vi.hoisted(() => ({ post: vi.fn(), toast: vi.fn(), user: null as { id: string } | null }));
vi.mock('@/lib/api', () => ({ api: { post: mocks.post }, errorMessage: (_e: unknown, fallback: string) => fallback }));
vi.mock('@/hooks/use-toast', () => ({ toast: mocks.toast }));
vi.mock('@/hooks/useAuthUser', () => ({ useAuthUser: () => ({ data: mocks.user }) }));
vi.mock('@/components/TriageHistory', () => ({ TriageHistory: ({ open }: { open: boolean }) => (open ? <div data-testid="triage-history" /> : null) }));

beforeEach(() => { vi.clearAllMocks(); mocks.user = null; window.sessionStorage.clear(); });
afterEach(cleanup);

function renderForm() {
  render(<MemoryRouter><QueryClientProvider client={new QueryClient()}><TriageForm /></QueryClientProvider></MemoryRouter>);
  return userEvent.setup();
}

// Avec @hookform/resolvers 3 et zod 4, le résolveur levait la ZodError au lieu de la rendre au
// formulaire : aucun message n'apparaissait et la soumission partait en rejet non géré.
it('questionnaire incomplet : les questions sans réponse sont signalées, rien n’est envoyé', async () => {
  const user = renderForm();
  await user.click(screen.getByLabelText('Conscient et orienté'));
  await user.click(screen.getByRole('button', { name: "Calculer le niveau d'urgence" }));

  await waitFor(() => expect(screen.getAllByText('Veuillez sélectionner une option')).toHaveLength(4));
  expect(mocks.post).not.toHaveBeenCalled();
});

it('questionnaire complet : réponses envoyées avec les symptômes par défaut, résultat du serveur affiché', async () => {
  mocks.post.mockResolvedValue({ id: null, score: 3, maxScore: 30, saved: false, urgencyLevel: 'semi-urgent', message: 'Consultez dans la journée', recommendations: ['Hydratez-vous'] });
  const user = renderForm();
  for (const label of ['Conscient et orienté', 'Respiration normale', 'Aucune', 'Aucun saignement', '4-6 (Modérée)']) {
    await user.click(screen.getByLabelText(label));
  }
  await user.click(screen.getByRole('button', { name: "Calculer le niveau d'urgence" }));

  await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/triage', { consciousness: 'conscious', breathing: 'normal', 'chest-pain': 'none', bleeding: 'none', 'pain-level': 'moderate', symptoms: [] }));
  expect(await screen.findByText('Consultez dans la journée')).toBeInTheDocument();
});

// Document 15 §64 : le bouton d'urgence vitale composait le 15 (SAMU français), injoignable au Bénin.
it('urgence vitale : lien d’appel vers le 112 (SAMU-Bénin)', async () => {
  mocks.post.mockResolvedValue({ id: null, score: 30, maxScore: 37, saved: false, urgencyLevel: 'immediate', message: 'URGENCE VITALE - Intervention immédiate requise', recommendations: ['Appeler le 112 (SAMU) immédiatement'] });
  const user = renderForm();
  for (const label of ['Conscient et orienté', 'Respiration normale', 'Aucune', 'Aucun saignement', '4-6 (Modérée)']) {
    await user.click(screen.getByLabelText(label));
  }
  await user.click(screen.getByRole('button', { name: "Calculer le niveau d'urgence" }));

  const call = await screen.findByRole('link', { name: 'Appeler le 112' });
  expect(call).toHaveAttribute('href', 'tel:112');
  expect(screen.queryByText(/Appeler le 15\b/)).not.toBeInTheDocument();
  // Document 15 §65 : score rapporté au maximum renvoyé par l'API, plus « 30/25 ».
  expect(screen.getByText('Score de triage: 30/37')).toBeInTheDocument();
});

// Document 15 §65 : l'écran de résultat ne contenait pas la fenêtre d'historique ; son bouton restait sans effet.
it('résultat affiché : « Voir l’historique » ouvre l’historique', async () => {
  mocks.user = { id: 'patient-1' };
  mocks.post.mockResolvedValue({ id: 't1', score: 3, maxScore: 37, saved: true, urgencyLevel: 'non-urgent', message: 'Non urgent - Consultation de routine', recommendations: [] });
  const user = renderForm();
  for (const label of ['Conscient et orienté', 'Respiration normale', 'Aucune', 'Aucun saignement', '4-6 (Modérée)']) {
    await user.click(screen.getByLabelText(label));
  }
  await user.click(screen.getByRole('button', { name: "Calculer le niveau d'urgence" }));
  await screen.findByText('Non urgent - Consultation de routine');

  expect(screen.queryByTestId('triage-history')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: "Voir l'historique" }));
  expect(screen.getByTestId('triage-history')).toBeInTheDocument();
});

// Document 15 §68 : hors connexion, rien n'est enregistré ; l'historique proposé restait toujours vide.
it('hors connexion : pas d’historique, connexion proposée avec retour sur l’onglet Triage', async () => {
  mocks.post.mockResolvedValue({ id: null, score: 3, maxScore: 37, saved: false, urgencyLevel: 'non-urgent', message: 'Non urgent - Consultation de routine', recommendations: [] });
  const user = renderForm();
  expect(screen.queryByRole('button', { name: "Voir l'historique des évaluations" })).not.toBeInTheDocument();
  expect(screen.getByText(/Évaluation non enregistrée hors connexion/)).toBeInTheDocument();

  for (const label of ['Conscient et orienté', 'Respiration normale', 'Aucune', 'Aucun saignement', '4-6 (Modérée)']) {
    await user.click(screen.getByLabelText(label));
  }
  await user.click(screen.getByRole('button', { name: "Calculer le niveau d'urgence" }));
  await screen.findByText('Non urgent - Consultation de routine');
  expect(screen.queryByRole('button', { name: "Voir l'historique" })).not.toBeInTheDocument();

  const login = screen.getByRole('link', { name: 'Se connecter' });
  expect(login).toHaveAttribute('href', '/login-email');
  await user.click(login);
  expect(JSON.parse(window.sessionStorage.getItem('domicares.return-to') ?? '{}').path).toBe('/dashboard/patient?tab=triage');
});

it('connecté : le questionnaire propose l’historique, sans message de connexion', () => {
  mocks.user = { id: 'patient-1' };
  renderForm();
  expect(screen.getByRole('button', { name: "Voir l'historique des évaluations" })).toBeInTheDocument();
  expect(screen.queryByText(/non enregistrée hors connexion/)).not.toBeInTheDocument();
});
