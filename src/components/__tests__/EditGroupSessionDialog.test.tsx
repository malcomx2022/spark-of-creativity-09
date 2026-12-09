import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { EditGroupSessionDialog } from '@/components/coach/EditGroupSessionDialog';

// Document 15 §46 : la fenêtre « Modifier la séance » repart des valeurs enregistrées à chaque ouverture et ne
// perd pas la saisie en cours quand la liste des séances est rechargée.
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  api: { get: vi.fn(async () => ({ practitioner_type: 'coach_sportif' })), patch: vi.fn() },
}));
vi.mock('@/hooks/useAuthUser', () => ({ useAuthUser: () => ({ data: { id: 'coach-1' } }) }));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn(), useToast: () => ({ toast: vi.fn() }) }));
afterEach(cleanup);

const saved = {
  id: 's1', session_name: 'Yoga matinal', session_type: 'groupe', max_participants: 10, min_participants: 3,
  scheduled_date: '2026-12-20', start_time: '08:00', end_time: '09:00', price_per_person: 10000, location: 'Cotonou',
  description: '',
};

let reload: (() => void) | undefined;
function Host() {
  const [open, setOpen] = useState(false);
  // Un rechargement de la liste fournit un nouvel objet pour la même séance.
  const [session, setSession] = useState(saved);
  reload = () => setSession({ ...saved });
  return (
    <QueryClientProvider client={new QueryClient()}>
      <button type="button" onClick={() => setOpen(true)}>Modifier Yoga matinal</button>
      <EditGroupSessionDialog session={session} open={open} onOpenChange={setOpen} />
    </QueryClientProvider>
  );
}

it('une modification annulée n’est pas reprise à la réouverture de la même séance', async () => {
  const user = userEvent.setup();
  render(<Host />);
  await user.click(screen.getByRole('button', { name: 'Modifier Yoga matinal' }));
  const name = await screen.findByLabelText(/Nom de la séance/);
  expect(name).toHaveValue('Yoga matinal');
  await user.clear(name);
  await user.type(name, 'Nom abandonné');
  await user.click(screen.getByRole('button', { name: 'Annuler' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Modifier Yoga matinal' }));
  expect(await screen.findByLabelText(/Nom de la séance/)).toHaveValue('Yoga matinal');
});

it('un rechargement de la liste pendant la saisie conserve la modification en cours', async () => {
  const user = userEvent.setup();
  render(<Host />);
  await user.click(screen.getByRole('button', { name: 'Modifier Yoga matinal' }));
  const name = await screen.findByLabelText(/Nom de la séance/);
  await user.clear(name);
  await user.type(name, 'Yoga du soir');
  act(() => reload?.());
  expect(screen.getByLabelText(/Nom de la séance/)).toHaveValue('Yoga du soir');
});
