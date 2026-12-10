import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { GroupSessionCard } from '@/components/coach/GroupSessionCard';

// Document 15 §86 : le coach ouvre la liste des inscrits d'une séance (GET /group-sessions/:id/participants) ;
// le numéro n'apparaît que pour une inscription payée.
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  api: { get: vi.fn(), post: vi.fn() },
  onTableChange: () => () => undefined,
}));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn(), useToast: () => ({ toast: vi.fn() }) }));

const session = {
  id: 's1', session_name: 'Yoga matinal', session_type: 'groupe', max_participants: 10, min_participants: 2,
  current_participants: 2, scheduled_date: '2099-12-20', start_time: '08:00', end_time: '09:00', price_per_person: 10000,
  location: 'Cotonou', status: 'confirmee', description: '',
};

beforeEach(() => {
  vi.mocked(api.get).mockReset();
});
afterEach(cleanup);

const renderCard = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <GroupSessionCard isCoachView session={session} />
    </QueryClientProvider>,
  );

it('le coach ouvre la liste : noms, état du paiement et téléphone des seuls payés', async () => {
  vi.mocked(api.get).mockImplementation(async (url: string) => {
    if (url === '/group-sessions/s1/participants') {
      return [
        { id: 'r1', patient_id: 'u1', payment_status: 'paid', joined_at: '2026-12-01T10:00:00Z', full_name: 'Awa Dossou', phone: '+2290197000001' },
        { id: 'r2', patient_id: 'u2', payment_status: 'pending', joined_at: '2026-12-02T10:00:00Z', full_name: 'Koffi Agbo', phone: null },
      ];
    }
    return { participants_paid: 1, participants_pending: 1 };
  });
  const user = userEvent.setup();
  renderCard();
  // La liste n'est chargée qu'à l'ouverture.
  expect(api.get).not.toHaveBeenCalledWith('/group-sessions/s1/participants');
  await user.click(screen.getByRole('button', { name: 'Voir les participants de « Yoga matinal »' }));
  const list = await screen.findByRole('list', { name: 'Participants' });
  const rows = within(list).getAllByRole('listitem');
  expect(rows).toHaveLength(2);
  expect(within(rows[0]).getByText('Awa Dossou')).toBeInTheDocument();
  expect(within(rows[0]).getByText('Payé')).toBeInTheDocument();
  expect(within(rows[0]).getByRole('link', { name: 'Appeler Awa Dossou au +2290197000001' })).toHaveAttribute('href', 'tel:+2290197000001');
  expect(within(rows[1]).getByText('Koffi Agbo')).toBeInTheDocument();
  expect(within(rows[1]).getByText('Paiement en attente')).toBeInTheDocument();
  expect(within(rows[1]).queryByRole('link')).not.toBeInTheDocument();
  expect(screen.getByText(/2 inscrits, dont 1 payé\./)).toBeInTheDocument();
});

it('aucun inscrit et erreur de chargement avec nouvelle tentative', async () => {
  let fail = true;
  vi.mocked(api.get).mockImplementation(async (url: string) => {
    if (url === '/group-sessions/s1/participants') {
      if (fail) throw new Error('réseau');
      return [];
    }
    return { participants_paid: 0, participants_pending: 0 };
  });
  const user = userEvent.setup();
  renderCard();
  await user.click(screen.getByRole('button', { name: 'Voir les participants de « Yoga matinal »' }));
  expect(await screen.findByText('Impossible de charger les participants.')).toBeInTheDocument();
  fail = false;
  await user.click(screen.getByRole('button', { name: 'Réessayer' }));
  expect(await screen.findByText('Aucun inscrit pour le moment.')).toBeInTheDocument();
});

it('vue patient : pas d’accès à la liste des inscrits', async () => {
  vi.mocked(api.get).mockResolvedValue({ my_registration: null });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <GroupSessionCard session={session} />
    </QueryClientProvider>,
  );
  expect(screen.queryByRole('button', { name: /Voir les participants/ })).not.toBeInTheDocument();
});
