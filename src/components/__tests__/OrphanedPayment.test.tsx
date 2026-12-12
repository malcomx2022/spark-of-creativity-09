import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PersistedPaymentState } from '@/lib/payment-storage';
import AppointmentsTab from '../dashboard/tabs/AppointmentsTab';

// Document 15 §56 : le paiement mémorisé par FedaPayWidget est signalé par l'onglet Rendez-vous
// après un rechargement, vérifié auprès de l'API, puis purgé une fois réglé ou annulé.

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  toast: vi.fn(),
  getPersisted: vi.fn(),
  clearPersisted: vi.fn(),
  appointments: [] as Record<string, unknown>[],
}));

vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, post: mocks.post },
  errorMessage: (error: unknown) => (error instanceof Error ? error.message : String(error)),
}));
vi.mock('@/hooks/use-toast', () => ({ toast: mocks.toast }));
vi.mock('@/lib/payment-storage', () => ({
  getPersistedPaymentState: mocks.getPersisted,
  clearPersistedPaymentState: mocks.clearPersisted,
}));
vi.mock('@/hooks/useAuthUser', () => ({ useAuthUser: () => ({ data: { id: 'patient-1', email: 'awa@example.invalid', metadata: {} } }) }));
vi.mock('@/hooks/useAppointments', () => ({
  usePatientAppointments: () => ({ data: { data: mocks.appointments, count: mocks.appointments.length }, isLoading: false, refetch: vi.fn(), isFetching: false }),
  useMutateAppointment: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCreateAppointment: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('@/components/NewAppointmentDialog', () => ({ NewAppointmentDialog: () => null }));
vi.mock('@/components/PractitionerTracking', () => ({ PractitionerTracking: () => null }));

const APPOINTMENT = '7f1c2e4a-0000-4000-8000-000000000001';

function persisted(overrides: Partial<PersistedPaymentState> = {}): PersistedPaymentState {
  return {
    appointmentId: APPOINTMENT,
    amount: 15000,
    paymentMethod: 'mtn',
    phoneNumber: '',
    paymentStatus: 'pending',
    paymentUrl: null,
    paymentId: 'pay-1',
    transactionId: '530207',
    expiresAt: null,
    useSavedMethod: false,
    selectedSavedMethod: '',
    lastUpdated: Date.now(),
    ...overrides,
  };
}

function renderTab() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AppointmentsTab onPaymentRequired={vi.fn()} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.appointments = [];
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('signale un paiement resté en attente côté serveur et permet de l’annuler', async () => {
  mocks.getPersisted.mockReturnValue(persisted());
  mocks.get.mockImplementation((path: string) => {
    if (path === '/payments/pay-1') return Promise.resolve({ id: 'pay-1', appointment_id: APPOINTMENT, status: 'pending', payout_status: null });
    if (path === '/payments') return Promise.resolve([]);
    return Promise.reject(new Error(`GET inattendu ${path}`));
  });
  mocks.post.mockResolvedValue({ success: true, paymentId: 'pay-1', status: 'canceled' });
  const user = renderTab();

  expect(await screen.findByText('Paiement interrompu détecté')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: /Annuler/ }));

  await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/payments/pay-1/cancel'));
  expect(mocks.clearPersisted).toHaveBeenCalled();
  await waitFor(() => expect(screen.queryByText('Paiement interrompu détecté')).not.toBeInTheDocument());
});

it('un paiement réglé entre-temps (webhook) est confirmé sans bandeau', async () => {
  mocks.getPersisted.mockReturnValue(persisted());
  mocks.get.mockImplementation((path: string) => {
    if (path === '/payments/pay-1') return Promise.resolve({ id: 'pay-1', appointment_id: APPOINTMENT, status: 'paid', payout_status: 'held' });
    if (path === '/payments') return Promise.resolve([]);
    return Promise.reject(new Error(`GET inattendu ${path}`));
  });
  renderTab();

  await waitFor(() => expect(mocks.clearPersisted).toHaveBeenCalled());
  expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: '✅ Paiement confirmé' }));
  expect(screen.queryByText('Paiement interrompu détecté')).not.toBeInTheDocument();
});

it('sans paiement mémorisé, aucun bandeau ni appel au paiement', async () => {
  mocks.getPersisted.mockReturnValue(null);
  mocks.get.mockResolvedValue([]);
  renderTab();

  await waitFor(() => expect(mocks.getPersisted).toHaveBeenCalled());
  expect(screen.queryByText('Paiement interrompu détecté')).not.toBeInTheDocument();
  expect(mocks.get).not.toHaveBeenCalledWith(expect.stringMatching(/^\/payments\/pay-/));
});

// Document 15 §97 : un rendez-vous confirmé dont le paiement est remboursé en partie reste payé ;
// il n'apparaît pas dans « Paiement requis », et seuls les paiements encaissés sont demandés à l'API.
it('rendez-vous confirmé et payé puis remboursé en partie : pas de « Paiement requis »', async () => {
  mocks.getPersisted.mockReturnValue(null);
  const base = { practitionerName: 'Docteur Gamma', specialty: 'Généraliste', date: '2026-12-20', time: '10:00', paymentAmount: 15000 };
  mocks.appointments = [
    { ...base, id: APPOINTMENT, status: 'confirmed' },
    { ...base, id: 'apt-a-payer', status: 'confirmed', practitionerName: 'Docteur Delta' },
  ];
  mocks.get.mockImplementation((path: string) => {
    if (path === '/payments') return Promise.resolve([{ id: 'pay-1', appointment_id: APPOINTMENT, status: 'partially_refunded', payout_status: 'held' }]);
    return Promise.resolve([]);
  });
  renderTab();

  expect(await screen.findByText('Paiement requis (1)')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Payer maintenant le rendez-vous avec Docteur Delta/ })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Payer maintenant le rendez-vous avec Docteur Gamma/ })).not.toBeInTheDocument();
  expect(mocks.get).toHaveBeenCalledWith('/payments', { query: { status: 'authorized,paid,partially_refunded', limit: 200 } });
});
