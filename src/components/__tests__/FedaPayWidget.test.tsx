import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { FedaPayCheckoutOptions, FedaPayCompletePayload } from '@/lib/fedapay-widget';
import { FedaPayWidget } from '../FedaPayWidget';

const mocks = vi.hoisted(() => {
  class FakeApiError extends Error {
    constructor(readonly status: number, message: string, readonly body?: unknown) { super(message); }
  }
  return {
    FakeApiError,
    get: vi.fn(),
    post: vi.fn(),
    toast: vi.fn(),
    addPaymentMethod: vi.fn(),
    clearPersisted: vi.fn(),
    setPersisted: vi.fn(),
    init: vi.fn(),
  };
});

vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, post: mocks.post },
  auth: { getUser: () => ({ id: 'patient-1', email: 'awa@example.invalid' }), getSession: () => ({ accessToken: 'jeton' }) },
  errorMessage: (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback),
  isApiError: (error: unknown, status?: number) => error instanceof mocks.FakeApiError && (status === undefined || error.status === status),
}));
vi.mock('@/hooks/use-toast', () => ({ toast: mocks.toast }));
vi.mock('@/hooks/useSavedPaymentMethods', () => ({ useSavedPaymentMethods: () => ({ paymentMethods: [], addPaymentMethod: mocks.addPaymentMethod }) }));
vi.mock('@/lib/payment-storage', () => ({ clearPersistedPaymentState: mocks.clearPersisted, setPersistedPaymentState: mocks.setPersisted }));
vi.mock('@/lib/fedapay-widget', () => ({ loadFedaPayCheckout: () => Promise.resolve(true) }));

const APPOINTMENT = '7f1c2e4a-0000-4000-8000-000000000001';

function route(path: string) {
  if (path === '/payments/config') return Promise.resolve({ publicKey: 'pk_sandbox_test', environment: 'sandbox', provider: 'fedapay' });
  if (path === '/profile') return Promise.resolve({ full_name: 'Awa Patiente', phone: '+22966000001' });
  if (path === '/payments') return Promise.resolve([{ id: 'pay-1', status: 'pending' }]);
  return Promise.reject(new Error(`GET inattendu ${path}`));
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.get.mockImplementation(route);
  window.FedaPay = { init: mocks.init, CHECKOUT_COMPLETED: 1, DIALOG_DISMISSED: 2 };
  mocks.init.mockReturnValue({ open: vi.fn(), close: vi.fn() });
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderWidget() {
  const props = { onOpenChange: vi.fn(), onSuccess: vi.fn(), onComplete: vi.fn(), onError: vi.fn() };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vi.spyOn(client, 'invalidateQueries').mockResolvedValue();
  vi.spyOn(client, 'refetchQueries').mockResolvedValue();
  render(
    <QueryClientProvider client={client}>
      <FedaPayWidget open appointmentId={APPOINTMENT} amount={15000} {...props} />
    </QueryClientProvider>,
  );
  return { ...props, user: userEvent.setup() };
}

/** Attend le préremplissage du profil et de la configuration, puis soumet le formulaire. */
async function submit(user: ReturnType<typeof userEvent.setup>) {
  await waitFor(() => expect(screen.getByLabelText('Nom complet *')).toHaveValue('Awa Patiente'));
  await screen.findByText(/Mode Test/);
  await user.click(screen.getByRole('button', { name: /^Payer/ }));
}

function initOptions(): FedaPayCheckoutOptions {
  expect(mocks.init).toHaveBeenCalledTimes(1);
  return mocks.init.mock.calls[0][0];
}

it('crée le paiement avec le numéro normalisé puis ouvre le widget FedaPay sur la transaction', async () => {
  mocks.post.mockResolvedValue({ transactionId: '530207', paymentId: 'pay-1' });
  const { user } = renderWidget();
  await submit(user);

  await waitFor(() => expect(mocks.init).toHaveBeenCalled());
  expect(mocks.post).toHaveBeenCalledWith('/payments', {
    appointmentId: APPOINTMENT,
    amount: 15000,
    paymentMethod: 'mtn',
    phoneNumber: '+22966000001',
    payerName: 'Awa Patiente',
    payerEmail: 'awa@example.invalid',
  }, { timeoutMs: 60_000 });
  const options = initOptions();
  expect(options).toMatchObject({
    public_key: 'pk_sandbox_test',
    transaction: { id: 530207, amount: 15000 },
    customer: { email: 'awa@example.invalid', firstname: 'Awa', lastname: 'Patiente', phone_number: { number: '66000001', country: 'bj' } },
    currency: { iso: 'XOF' },
    container: '#fedapay-container',
  });
  expect(screen.getByText('Complétez votre paiement')).toBeInTheDocument();
});

it('mémorise le paiement créé, sans numéro ni nom, pour le retrouver après un rechargement (doc 15 §56)', async () => {
  mocks.post.mockResolvedValue({ transactionId: '530207', paymentId: 'pay-1', paymentUrl: 'https://sandbox-checkout.fedapay.com/x' });
  const { user } = renderWidget();
  await submit(user);

  await waitFor(() => expect(mocks.setPersisted).toHaveBeenCalledTimes(1));
  const state = mocks.setPersisted.mock.calls[0][0];
  expect(state).toMatchObject({
    appointmentId: APPOINTMENT,
    amount: 15000,
    paymentMethod: 'mtn',
    phoneNumber: '',
    paymentStatus: 'pending',
    paymentId: 'pay-1',
    transactionId: '530207',
    paymentUrl: 'https://sandbox-checkout.fedapay.com/x',
  });
  expect(state).not.toHaveProperty('payerName');
  expect(state).not.toHaveProperty('payerEmail');
  expect(typeof state.lastUpdated).toBe('number');
});

it("refuse un numéro incomplet sans appeler l'API", async () => {
  mocks.get.mockImplementation((path: string) => (path === '/profile' ? Promise.resolve({ full_name: 'Awa Patiente', phone: '+2296600' }) : route(path)));
  const { user } = renderWidget();
  await submit(user);
  expect(mocks.post).not.toHaveBeenCalled();
  expect(mocks.init).not.toHaveBeenCalled();
  expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Erreur', variant: 'destructive' }));
});

it("paiement déjà en cours (409) : ni échec affiché ni widget ouvert, la fenêtre propose de vérifier ou d'annuler (doc 15 §104)", async () => {
  mocks.post.mockRejectedValue(new mocks.FakeApiError(409, 'Un paiement est déjà en cours', { error: 'PAYMENT_IN_PROGRESS', paymentId: 'pay-0' }));
  const { user, onError } = renderWidget();
  await submit(user);

  expect(await screen.findByText('Un paiement est déjà ouvert pour ce rendez-vous')).toBeInTheDocument();
  expect(screen.getByText('Un paiement est déjà en cours')).toBeInTheDocument();
  expect(screen.queryByText(/Le paiement a échoué ou a été annulé/)).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Vérifier le paiement' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Annuler et réessayer' })).toBeInTheDocument();
  expect(mocks.init).not.toHaveBeenCalled();
  expect(onError).not.toHaveBeenCalled();
  expect(mocks.setPersisted).not.toHaveBeenCalled();
});

it('paiement ouvert validé chez FedaPay : « Vérifier le paiement » le confirme et ferme la fenêtre', async () => {
  mocks.post.mockImplementation((path: string) => path === '/payments'
    ? Promise.reject(new mocks.FakeApiError(409, 'Un paiement est déjà en cours', { error: 'PAYMENT_IN_PROGRESS', paymentId: 'pay-0' }))
    : Promise.resolve(path === '/payments/pay-0/sync' ? { synced: true, status: 'paid' } : {}));
  const { user, onSuccess, onOpenChange } = renderWidget();
  await submit(user);
  await user.click(await screen.findByRole('button', { name: 'Vérifier le paiement' }));

  expect(mocks.post).toHaveBeenCalledWith('/payments/pay-0/sync', {});
  expect(await screen.findByText(/Paiement confirmé !/)).toBeInTheDocument();
  expect(onSuccess).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false), { timeout: 4000 });
});

it('paiement ouvert encore en attente : la vérification le dit, la fenêtre reste sur le choix', async () => {
  mocks.post.mockImplementation((path: string) => path === '/payments'
    ? Promise.reject(new mocks.FakeApiError(409, 'Un paiement est déjà en cours', { error: 'PAYMENT_IN_PROGRESS', paymentId: 'pay-0' }))
    : Promise.resolve({ synced: true, status: 'pending' }));
  const { user, onSuccess } = renderWidget();
  await submit(user);
  await user.click(await screen.findByRole('button', { name: 'Vérifier le paiement' }));

  await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Paiement toujours en attente' })));
  expect(screen.getByText('Un paiement est déjà ouvert pour ce rendez-vous')).toBeInTheDocument();
  expect(onSuccess).not.toHaveBeenCalled();
});

it('« Annuler et réessayer » annule le paiement ouvert et rouvre le formulaire, sans recharger la page', async () => {
  mocks.post.mockImplementationOnce(() => Promise.reject(new mocks.FakeApiError(409, 'Un paiement est déjà en cours', { error: 'PAYMENT_IN_PROGRESS', paymentId: 'pay-0' })));
  mocks.post.mockImplementation((path: string) => Promise.resolve(path === '/payments' ? { transactionId: '530208', paymentId: 'pay-2' } : {}));
  const { user } = renderWidget();
  await submit(user);
  await user.click(await screen.findByRole('button', { name: 'Annuler et réessayer' }));

  expect(mocks.post).toHaveBeenCalledWith('/payments/pay-0/cancel', {});
  expect(await screen.findByLabelText('Nom complet *')).toHaveValue('Awa Patiente');
  await user.click(screen.getByRole('button', { name: /^Payer/ }));
  await waitFor(() => expect(mocks.init).toHaveBeenCalled());
  expect(initOptions().transaction).toMatchObject({ id: 530208 });
});

// Document 15 §97 : rendez-vous déjà encaissé (409 ALREADY_PAID) : ni « paiement en cours » ni
// « Annuler et réessayer » ; les listes sont rafraîchies et la fenêtre se ferme.
it('rendez-vous déjà payé (409 ALREADY_PAID) : signalé comme réglé, listes rafraîchies et fenêtre fermée', async () => {
  mocks.post.mockRejectedValue(new mocks.FakeApiError(409, 'Ce rendez-vous est déjà payé', { error: 'ALREADY_PAID', paymentId: 'pay-0' }));
  const { user, onError, onOpenChange } = renderWidget();
  await submit(user);

  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Rendez-vous déjà payé' }));
  expect(mocks.toast).not.toHaveBeenCalledWith(expect.objectContaining({ title: '⏳ Paiement déjà en cours' }));
  expect(mocks.init).not.toHaveBeenCalled();
  expect(onError).not.toHaveBeenCalled();
});

it("une autre erreur de l'API est remontée à onError et purge l'état de paiement persisté", async () => {
  mocks.post.mockRejectedValue(new mocks.FakeApiError(400, 'Le montant ne correspond pas au tarif'));
  const { user, onError, onSuccess } = renderWidget();
  await submit(user);

  await waitFor(() => expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: 'Le montant ne correspond pas au tarif' })));
  expect(mocks.clearPersisted).toHaveBeenCalled();
  expect(onSuccess).not.toHaveBeenCalled();
  expect(mocks.setPersisted).not.toHaveBeenCalled();
});

it('paiement terminé : succès affiché, méthode enregistrée si demandé, puis synchronisation du paiement', async () => {
  mocks.post.mockImplementation((path: string) => Promise.resolve(path === '/payments' ? { transactionId: 530207 } : {}));
  mocks.addPaymentMethod.mockResolvedValue({});
  const { user, onSuccess, onComplete } = renderWidget();
  await waitFor(() => expect(screen.getByLabelText('Nom complet *')).toHaveValue('Awa Patiente'));
  await user.click(screen.getByLabelText('Enregistrer cette méthode pour plus tard'));
  await submit(user);
  await waitFor(() => expect(mocks.init).toHaveBeenCalled());

  const payload: FedaPayCompletePayload = { reason: 'CHECKOUT COMPLETE', transaction: { id: 530207, status: 'approved', amount: 15000, description: '' } };
  await initOptions().onComplete?.(payload);

  expect(await screen.findByText(/Paiement confirmé !/)).toBeInTheDocument();
  expect(onSuccess).toHaveBeenCalledTimes(1);
  expect(onComplete).toHaveBeenCalledTimes(1);
  expect(mocks.addPaymentMethod).toHaveBeenCalledWith({ provider: 'mtn', phoneNumber: '+22966000001', setAsDefault: true });
  // Le serveur reste la source de vérité : le paiement ouvert est resynchronisé après le retour du widget.
  await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/payments/pay-1/sync', {}), { timeout: 4000 });
});

it('fenêtre FedaPay fermée : paiement annulé, aucun succès signalé', async () => {
  mocks.post.mockResolvedValue({ transactionId: 530207 });
  const { user, onSuccess } = renderWidget();
  await submit(user);
  await waitFor(() => expect(mocks.init).toHaveBeenCalled());

  await initOptions().onComplete?.({ reason: 2, transaction: { id: 530207, status: 'pending', amount: 15000, description: '' } });

  expect(await screen.findByText(/Le paiement a échoué ou a été annulé/)).toBeInTheDocument();
  expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: '❌ Paiement annulé' }));
  expect(onSuccess).not.toHaveBeenCalled();
  expect(mocks.addPaymentMethod).not.toHaveBeenCalled();
  // Plus d'impasse : « Réessayer » rouvre le formulaire.
  await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
  expect(await screen.findByLabelText('Nom complet *')).toBeInTheDocument();
});

it('accepte un numéro béninois à 10 chiffres (préfixe 01) et affiche les numéros de test sandbox', async () => {
  mocks.post.mockResolvedValue({ transactionId: '530207', paymentId: 'pay-1' });
  const { user } = renderWidget();
  await waitFor(() => expect(screen.getByLabelText('Nom complet *')).toHaveValue('Awa Patiente'));
  const sandboxItem = (text: string) => (_: string, el: Element | null) => el?.tagName === 'LI' && (el.textContent ?? '').includes(text);
  // Document 15 §106 : sandbox `momo_test`, sans distinction d'opérateur.
  expect(await screen.findByText(sandboxItem('Paiement réussi : +229 01 66 00 00 01 ou +229 01 64 00 00 01'))).toBeInTheDocument();
  expect(screen.getByText(sandboxItem('Échec simulé : tout autre numéro'))).toBeInTheDocument();

  const phone = screen.getByLabelText('Numéro de téléphone *');
  await user.clear(phone);
  await user.type(phone, '0166000001');
  expect(phone).toHaveValue('0166000001');
  await user.click(screen.getByRole('button', { name: /^Payer/ }));

  await waitFor(() => expect(mocks.init).toHaveBeenCalled());
  expect(mocks.post).toHaveBeenCalledWith('/payments', expect.objectContaining({ phoneNumber: '+2290166000001' }), { timeoutMs: 60_000 });
  expect(initOptions().customer).toMatchObject({ phone_number: { number: '0166000001', country: 'bj' } });
});

it("refuse un numéro à 10 chiffres sans le préfixe 01 sans appeler l'API", async () => {
  const { user } = renderWidget();
  await waitFor(() => expect(screen.getByLabelText('Nom complet *')).toHaveValue('Awa Patiente'));
  const phone = screen.getByLabelText('Numéro de téléphone *');
  await user.clear(phone);
  await user.type(phone, '9966000001');
  await user.click(screen.getByRole('button', { name: /^Payer/ }));
  expect(mocks.post).not.toHaveBeenCalled();
  expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Erreur', variant: 'destructive' }));
});

it('les moyens de paiement portent les logos MTN et Moov Money, plus des émojis (doc 15 §105)', async () => {
  renderWidget();
  const mtn = await screen.findByRole('img', { name: 'MTN' });
  const moov = screen.getByRole('img', { name: 'Moov Money' });
  expect(mtn.getAttribute('src')).toMatch(/mtn/);
  expect(moov.getAttribute('src')).toMatch(/moov/);
  expect(screen.getByLabelText(/MTN Mobile Money/)).toBeInTheDocument();
  expect(screen.queryByText('📱')).not.toBeInTheDocument();
  expect(screen.queryByText('💰')).not.toBeInTheDocument();
});

it('formulaire FedaPay intégré : lien de repli vers la page FedaPay de la même transaction (doc 15 §106)', async () => {
  mocks.post.mockResolvedValue({ transactionId: '530207', paymentId: 'pay-1', paymentUrl: 'https://sandbox-process.fedapay.com/tok_123' });
  const { user } = renderWidget();
  await submit(user);
  await waitFor(() => expect(mocks.init).toHaveBeenCalled());
  expect(screen.getByRole('link', { name: 'Ouvrir la page de paiement FedaPay' })).toHaveAttribute('href', 'https://sandbox-process.fedapay.com/tok_123');
});

it("une URL de paiement qui n'est pas servie par FedaPay en HTTPS n'est pas proposée", async () => {
  mocks.post.mockResolvedValue({ transactionId: '530207', paymentId: 'pay-1', paymentUrl: 'https://fedapay.com.example.invalid/tok' });
  const { user } = renderWidget();
  await submit(user);
  await waitFor(() => expect(mocks.init).toHaveBeenCalled());
  expect(screen.queryByRole('link', { name: 'Ouvrir la page de paiement FedaPay' })).not.toBeInTheDocument();
});
