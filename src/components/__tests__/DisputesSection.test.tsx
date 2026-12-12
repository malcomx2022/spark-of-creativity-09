import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { DisputesSection } from '@/components/dashboard/DisputesSection';
import { ApiError } from '@/lib/api';

// Document 15 §83 : le patient retrouve ses signalements, leur statut et la réponse de l'équipe.
const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  api: { get: mocks.get },
}));
vi.mock('@/hooks/useAuthUser', () => ({ useAuthUser: () => ({ data: { id: 'patient-1' } }) }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const base = {
  raised_by: 'patient-1', appointment_id: 'rdv-1', resolved_at: null, updated_at: null, appointment_time: '09:00:00', practitioner_name: 'Inf. Koffi', specialty: 'infirmier',
  created_at: '2026-12-08T10:15:00.000Z', appointment_date: '2026-12-07',
};
const investigating = { ...base, id: 'l-1', subject: 'Problème avec la consultation - Inf. Koffi', description: 'Soin écourté.', status: 'investigating', resolution: null };
const resolved = { ...base, id: 'l-2', subject: 'Retard important', description: 'Arrivée avec 2 h de retard.', status: 'resolved', resolution: 'Remboursement partiel accordé.', resolved_at: '2026-12-09T08:00:00.000Z' };

function mount() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter><DisputesSection /></MemoryRouter>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

it('liste les signalements avec leur statut, la consultation et la réponse de l’équipe', async () => {
  mocks.get.mockResolvedValue({ data: [investigating, resolved], count: 2 });
  mount();
  const list = await screen.findByRole('list', { name: 'Signalements' });
  expect(mocks.get).toHaveBeenCalledWith('/disputes', { query: { page: 0, limit: 10 } });
  const [first, second] = within(list).getAllByRole('listitem');
  expect(first).toHaveTextContent('Problème avec la consultation - Inf. Koffi');
  expect(first).toHaveTextContent('En cours d’examen');
  expect(first).toHaveTextContent('Notre équipe examine votre signalement.');
  expect(first).toHaveTextContent('lundi 7 décembre 2026 à 09:00 avec Inf. Koffi');
  expect(first).toHaveTextContent('Soin écourté.');
  expect(second).toHaveTextContent('Résolu');
  expect(second).toHaveTextContent('Réponse de notre équipe');
  expect(second).toHaveTextContent('Remboursement partiel accordé.');
});

it('sans signalement : explique où signaler un problème', async () => {
  mocks.get.mockResolvedValue({ data: [], count: 0 });
  mount();
  expect(await screen.findByText('Aucun signalement')).toBeInTheDocument();
  expect(screen.getByText(/depuis « Confirmer la consultation »/)).toBeInTheDocument();
});

it('pagine au-delà de 10 signalements', async () => {
  mocks.get.mockResolvedValue({ data: [investigating], count: 12 });
  const user = mount();
  expect(await screen.findByText('Page 1 sur 2')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Suivant' }));
  await waitFor(() => expect(mocks.get).toHaveBeenCalledWith('/disputes', { query: { page: 1, limit: 10 } }));
  expect(await screen.findByText('Page 2 sur 2')).toBeInTheDocument();
});

it('erreur de chargement : message de l’API et nouvel essai', async () => {
  mocks.get.mockRejectedValueOnce(new ApiError(503, 'Service momentanément indisponible')).mockResolvedValue({ data: [resolved], count: 1 });
  const user = mount();
  expect(await screen.findByText('Service momentanément indisponible')).toBeInTheDocument();
  // Document 15 §101 : un seul bouton de relecture en erreur.
  expect(screen.queryByRole('button', { name: /Actualiser/ })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Réessayer' }));
  expect(await screen.findByText('Retard important')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Actualiser/ })).toBeInTheDocument();
});

it('« Échanges avec notre équipe » ouvre le fil du signalement', async () => {
  mocks.get.mockImplementation((url: string) => Promise.resolve(url === '/disputes' ? { data: [investigating], count: 1 } : [
    { id: 'm1', dispute_id: 'l-1', sender_id: 'admin-1', sender_name: 'Bio Admin', message: 'Pouvez-vous préciser l’heure d’arrivée ?', created_at: '2026-12-08T11:00:00.000Z' },
  ]));
  const user = mount();
  const toggle = await screen.findByRole('button', { name: 'Échanges avec notre équipe sur « Problème avec la consultation - Inf. Koffi »' });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(mocks.get).not.toHaveBeenCalledWith('/disputes/l-1/messages');
  await user.click(toggle);
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect(await screen.findByText('Pouvez-vous préciser l’heure d’arrivée ?')).toBeInTheDocument();
  expect(screen.getByText('Équipe DomiCares')).toBeInTheDocument();
  expect(screen.getByLabelText('Écrire à notre équipe')).toBeInTheDocument();
});
