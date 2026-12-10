import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DisputeThread } from '@/components/DisputeThread';
import { ApiError } from '@/lib/api';

// Document 15 §84 : le déclarant et l'équipe échangent sur un litige (GET/POST /disputes/:id/messages).
const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), toast: vi.fn(), me: 'patient-1' }));
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  api: { get: mocks.get, post: mocks.post },
}));
vi.mock('@/hooks/use-toast', () => ({ toast: mocks.toast, useToast: () => ({ toast: mocks.toast }) }));
vi.mock('@/hooks/useAuthUser', () => ({ useAuthUser: () => ({ data: { id: mocks.me } }) }));
afterEach(() => { cleanup(); vi.clearAllMocks(); mocks.me = 'patient-1'; });

const thread = [
  { id: 'm1', dispute_id: 'l-1', sender_id: 'patient-1', sender_name: 'Awa Dossou', message: 'Le pansement a été mal posé.', created_at: '2026-12-08T10:00:00.000Z' },
  { id: 'm2', dispute_id: 'l-1', sender_id: 'admin-1', sender_name: 'Bio Admin', message: 'Pouvez-vous envoyer une photo ?', created_at: '2026-12-08T11:00:00.000Z' },
];

function mount(viewer: 'admin' | 'party', closed = false) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <DisputeThread disputeId="l-1" raisedBy="patient-1" viewer={viewer} closed={closed} />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

it('déclarant : ses messages et ceux de l’équipe, sans le nom de l’administrateur', async () => {
  mocks.get.mockResolvedValue(thread);
  mount('party');
  const items = within(await screen.findByRole('list', { name: 'Messages' })).getAllByRole('listitem');
  expect(mocks.get).toHaveBeenCalledWith('/disputes/l-1/messages');
  expect(items[0]).toHaveTextContent('Vous');
  expect(items[0]).toHaveTextContent('Le pansement a été mal posé.');
  expect(items[1]).toHaveTextContent('Équipe DomiCares');
  expect(items[1]).not.toHaveTextContent('Bio Admin');
});

it('équipe : le déclarant est nommé, et la réponse lui est envoyée', async () => {
  mocks.me = 'admin-2';
  mocks.get.mockResolvedValue(thread);
  mocks.post.mockResolvedValue({ id: 'm3' });
  const user = mount('admin');
  const items = within(await screen.findByRole('list', { name: 'Messages' })).getAllByRole('listitem');
  expect(items[0]).toHaveTextContent('Awa Dossou (déclarant)');
  expect(items[1]).toHaveTextContent('Bio Admin (équipe)');
  const send = screen.getByRole('button', { name: 'Envoyer' });
  expect(send).toBeDisabled();
  await user.type(screen.getByLabelText('Répondre au déclarant'), '  Nous recontactons le praticien.  ');
  await user.click(send);
  await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/disputes/l-1/messages', { message: 'Nous recontactons le praticien.' }));
  await waitFor(() => expect(screen.getByLabelText('Répondre au déclarant')).toHaveValue(''));
  expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Message envoyé', description: 'Le déclarant est prévenu.' }));
  // La liste est relue après l'envoi.
  await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(2));
});

it('litige fermé : pas de formulaire, la raison est affichée', async () => {
  mocks.get.mockResolvedValue([]);
  mount('party', true);
  expect(await screen.findByText('Aucun message pour le moment.')).toBeInTheDocument();
  expect(screen.getByText('Ce litige est fermé : il n’accepte plus de message.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Envoyer' })).toBeNull();
});

it('refus de l’API : message affiché, texte saisi conservé', async () => {
  mocks.get.mockResolvedValue([]);
  mocks.post.mockRejectedValue(new ApiError(403, 'Ce litige est fermé'));
  const user = mount('party');
  await user.type(await screen.findByLabelText('Écrire à notre équipe'), 'Une précision');
  await user.click(screen.getByRole('button', { name: 'Envoyer' }));
  await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Message non envoyé', description: 'Ce litige est fermé', variant: 'destructive' })));
  expect(screen.getByLabelText('Écrire à notre équipe')).toHaveValue('Une précision');
});
