import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Document 15 §45 : les fenêtres d'action des listes d'administration (remboursements, tickets de support)
// s'ouvrent avec les données de la ligne choisie, sans reprendre la saisie d'une autre ligne, et se ferment
// après un enregistrement réussi.
const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, post: mocks.post, patch: mocks.patch },
  errorMessage: (error: Error) => error.message,
  onTableChange: () => () => {},
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn(), useToast: () => ({ toast: vi.fn() }) }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
);

const payment = (id: string, name: string, amount: number, status = 'paid') => ({
  id, amount, status, created_at: `2026-12-0${id.slice(-1)}T09:00:00.000Z`, patient_id: `u-${id}`, patient_name: name,
  patient_phone: null, appointment_practitioner_name: 'Koffi Kiné', appointment_specialty: null,
});

async function mountRefunds() {
  mocks.get.mockImplementation(async (path: string, options?: { query?: { status?: string } }) => {
    if (path === '/admin/finance/payments') {
      return { data: options?.query?.status === 'paid' ? [payment('pay2', 'Awa Patiente', 15000), payment('pay1', 'Ines Patiente', 8000)] : [] };
    }
    return { data: [] };
  });
  const { RefundsSection } = await import('@/components/admin/RefundsSection');
  render(<RefundsSection />, { wrapper });
  await screen.findByRole('button', { name: /^Rembourser Awa Patiente/ });
}

it('remboursement : la saisie abandonnée pour un paiement n’est pas reprise pour un autre', async () => {
  const user = userEvent.setup();
  await mountRefunds();

  await user.click(screen.getByRole('button', { name: /^Rembourser Awa Patiente/ }));
  let dialog = await screen.findByRole('dialog');
  expect(within(dialog).getByText(/Awa Patiente, 15\D?000 XOF/)).toBeInTheDocument();
  await user.type(within(dialog).getByLabelText('Raison'), 'Séance annulée par Awa');
  await user.keyboard('{Escape}');
  expect(screen.queryAllByRole('dialog')).toHaveLength(0);

  await user.click(screen.getByRole('button', { name: /^Rembourser Ines Patiente/ }));
  dialog = await screen.findByRole('dialog');
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  expect(within(dialog).getByText(/Ines Patiente, 8\D?000 XOF/)).toBeInTheDocument();
  expect(within(dialog).getByLabelText(/Montant Maximum/)).toHaveValue(8000);
  expect(within(dialog).getByLabelText('Raison')).toHaveValue('');
});

it('remboursement : enregistré une fois pour le paiement choisi, puis la fenêtre se ferme', async () => {
  const user = userEvent.setup();
  mocks.post.mockResolvedValue({ status: 'completed' });
  await mountRefunds();
  await user.click(screen.getByRole('button', { name: /^Rembourser Ines Patiente/ }));
  const dialog = await screen.findByRole('dialog');
  const amount = within(dialog).getByLabelText(/Montant Maximum/);
  await user.clear(amount);
  await user.type(amount, '3000');
  await user.type(within(dialog).getByLabelText('Raison'), 'Retard du praticien');
  await user.click(within(dialog).getByRole('button', { name: 'Confirmer le Remboursement' }));

  expect(mocks.post).toHaveBeenCalledTimes(1);
  expect(mocks.post).toHaveBeenCalledWith('/admin/finance/refunds', {
    paymentId: 'pay1', refundAmount: 3000, reason: 'Retard du praticien', channel: 'fedapay',
  }, { timeoutMs: 60_000 });
  await vi.waitFor(() => expect(screen.queryAllByRole('dialog')).toHaveLength(0));
});

// Document 15 §71 : un paiement partiellement remboursé n'offre que son restant remboursable.
it('remboursement : un paiement partiellement remboursé propose son restant, et un montant supérieur n’est pas envoyé', async () => {
  const user = userEvent.setup();
  mocks.get.mockImplementation(async (path: string, options?: { query?: { status?: string } }) => {
    if (path === '/admin/finance/payments') {
      return { data: options?.query?.status === 'partially_refunded' ? [{ ...payment('pay3', 'Remi Patient', 15000, 'partially_refunded'), refunded_amount: 10000 }] : [] };
    }
    return { data: [] };
  });
  const { RefundsSection } = await import('@/components/admin/RefundsSection');
  render(<RefundsSection />, { wrapper });
  await user.click(await screen.findByRole('button', { name: /^Rembourser Remi Patient/ }));
  expect(screen.getByText(/Déjà remboursé : 10\D?000 XOF/)).toBeInTheDocument();
  const dialog = await screen.findByRole('dialog');
  const amount = within(dialog).getByLabelText(/Montant Maximum: 5\D?000 XOF \(déjà remboursé : 10\D?000 XOF\)/);
  expect(amount).toHaveValue(5000);
  expect(amount).toHaveAttribute('max', '5000');

  await user.clear(amount);
  await user.type(amount, '6000');
  await user.type(within(dialog).getByLabelText('Raison'), 'Complément');
  await user.click(within(dialog).getByRole('button', { name: 'Confirmer le Remboursement' }));
  await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/ne peut pas dépasser 5\D?000 XOF/)));
  expect(mocks.post).not.toHaveBeenCalled();
});

const ticket = (id: string, subject: string, response?: string) => ({
  id, user_id: `u-${id}`, subject, description: `Description ${subject}`, status: 'ouvert', priority: 'normale',
  created_at: '2026-12-01T09:00:00.000Z', updated_at: '2026-12-01T09:00:00.000Z', admin_response: response,
  user_full_name: 'Awa', user_phone: null,
});

it('support : la mise à jour d’un ticket ferme sa fenêtre', async () => {
  const user = userEvent.setup();
  mocks.get.mockImplementation(async (path: string) => {
    if (path === '/admin/support/tickets') return { data: [ticket('t1', 'Paiement bloqué'), ticket('t2', 'Rendez-vous', 'Déjà répondu')] };
    if (path === '/admin/support/tickets/stats') return { open: 2, in_progress: 0, resolved: 0, closed: 0, faqs_total: 0, faqs_published: 0 };
    return [];
  });
  mocks.patch.mockResolvedValue(undefined);
  const { SupportSection } = await import('@/components/admin/SupportSection');
  render(<SupportSection />, { wrapper });

  await user.click(await screen.findByRole('button', { name: 'Gérer le ticket « Rendez-vous »' }));
  const dialog = await screen.findByRole('dialog');
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  expect(within(dialog).getByLabelText('Réponse admin')).toHaveValue('Déjà répondu');
  await user.clear(within(dialog).getByLabelText('Réponse admin'));
  await user.type(within(dialog).getByLabelText('Réponse admin'), 'Créneau déplacé');
  await user.click(within(dialog).getByRole('button', { name: 'Mettre à jour' }));

  expect(mocks.patch).toHaveBeenCalledWith('/admin/support/tickets/t2', { status: 'ouvert', response: 'Créneau déplacé' });
  await vi.waitFor(() => expect(screen.queryAllByRole('dialog')).toHaveLength(0));
});
