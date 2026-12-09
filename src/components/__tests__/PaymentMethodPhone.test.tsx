import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PaymentsSection } from '@/components/dashboard/PaymentsSection';

// Document 15 §67 : « Ajouter un moyen de paiement » suit la règle du paiement Mobile Money (+229, 8 ou 10 chiffres).
// Avant la correction, le champ était libre : « 0166000001 » partait « +0166000001 », sans indicatif.
const mocks = vi.hoisted(() => ({ add: vi.fn() }));
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  api: { get: vi.fn().mockResolvedValue([]), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));
vi.mock('@/hooks/useAuthUser', () => ({ useAuthUser: () => ({ data: { id: 'u1' } }) }));
vi.mock('@/hooks/useSavedPaymentMethods', () => ({
  useSavedPaymentMethods: () => ({
    paymentMethods: [], isLoading: false, addPaymentMethod: mocks.add,
    deletePaymentMethod: vi.fn(), setDefaultPaymentMethod: vi.fn(), getDecryptedPhone: vi.fn(),
  }),
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

async function openDialog() {
  const user = userEvent.setup();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><PaymentsSection /></QueryClientProvider>);
  await user.click(screen.getByRole('button', { name: 'Ajouter un moyen de paiement' }));
  return { user, field: await screen.findByLabelText('Numéro de téléphone') };
}

it('un numéro saisi au format local part avec l’indicatif +229', async () => {
  mocks.add.mockResolvedValue({ id: 'm1' });
  const { user, field } = await openDialog();
  await user.type(field, '0166000001');
  await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
  await waitFor(() => expect(mocks.add).toHaveBeenCalledWith({ provider: 'mtn', phoneNumber: '+2290166000001', setAsDefault: true }));
});

it('l’ancien format à 8 chiffres reste accepté, comme au paiement', async () => {
  mocks.add.mockResolvedValue({ id: 'm1' });
  const { user, field } = await openDialog();
  await user.type(field, '61234567');
  await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
  await waitFor(() => expect(mocks.add).toHaveBeenCalledWith(expect.objectContaining({ phoneNumber: '+22961234567' })));
});

it('un numéro à 10 chiffres sans 01 est signalé sur le champ et rien n’est envoyé', async () => {
  const { user, field } = await openDialog();
  await user.type(field, '0266000001');
  await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
  expect(await screen.findByText('Format de numéro invalide. Utilisez +229XXXXXXXX ou +22901XXXXXXXX')).toBeInTheDocument();
  expect(field).toHaveAttribute('aria-invalid', 'true');
  expect(mocks.add).not.toHaveBeenCalled();
});
