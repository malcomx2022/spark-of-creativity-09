import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FundsReleaseSection } from '../admin/FundsReleaseSection';

// Document 15 §59 : un paiement sous litige actif reste en retenue même après la période de hold ;
// l'écran ne le compte pas comme « prêt à libérer » et l'indique sur sa ligne.

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));

vi.mock('@/lib/api', () => ({
  api: { get: mocks.get, post: mocks.post },
  errorMessage: (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const past = new Date(Date.now() - 24 * 3_600_000).toISOString();
const future = new Date(Date.now() + 24 * 3_600_000).toISOString();
const row = (id: string, net: number, holdUntil: string, underDispute: boolean) => ({
  id: `${id}-0000-4000-8000-000000000000`,
  amount: net + 1_500,
  net_amount: net,
  hold_until: holdUntil,
  created_at: past,
  appointment_id: `apt-${id}`,
  practitioner_id: 'pr-1',
  practitioner_name: 'Coach Fit',
  under_dispute: underDispute,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.get.mockResolvedValue({
    data: [row('aaaaaaaa', 8_500, past, true), row('bbbbbbbb', 4_000, past, false), row('cccccccc', 2_000, future, false)],
  });
});
afterEach(cleanup);

function renderSection() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <FundsReleaseSection />
    </QueryClientProvider>,
  );
}

it('ne compte pas un paiement sous litige comme libérable, même après la période de hold', async () => {
  renderSection();

  expect(await screen.findByText('Litige en cours')).toBeInTheDocument();
  expect(screen.getByText("Bloqué jusqu'au traitement du litige")).toBeInTheDocument();
  // Seul le paiement échu sans litige est prêt ; le bouton n'en annonce qu'un.
  expect(screen.getByRole('button', { name: /Libérer manuellement \(1\)/ })).toBeEnabled();
  expect(screen.getAllByText('Prêt')).toHaveLength(1);
  expect(screen.getByText('2 paiements, dont 1 sous litige')).toBeInTheDocument();
});

it('sans paiement libérable, le bouton de libération manuelle reste désactivé', async () => {
  mocks.get.mockResolvedValue({ data: [row('aaaaaaaa', 8_500, past, true)] });
  renderSection();

  expect(await screen.findByText('Litige en cours')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Libérer manuellement \(0\)/ })).toBeDisabled();
});

// Document 15 §61 : la carte « Informations » affiche la durée de rétention renvoyée par l'API, et plus
// les 48 h codées en dur ni la fonction create-payment de l'ancienne pile.
it('affiche la durée de rétention configurée et la règle des litiges', async () => {
  mocks.get.mockResolvedValue({ data: [row('bbbbbbbb', 4_000, past, false)], hold_period_days: 3 });
  renderSection();

  expect(await screen.findByText(/3 jours \(72 h\) après le paiement/)).toBeInTheDocument();
  expect(screen.getByText(/litige ouvert ou en cours d'examen n'est pas libéré/)).toBeInTheDocument();
  expect(document.body.textContent).not.toMatch(/create-payment|48\s?h|minute 0/);
});

it('sans durée renvoyée, n’en invente pas', async () => {
  renderSection();

  expect(await screen.findByText(/selon la configuration après le paiement/)).toBeInTheDocument();
  expect(document.body.textContent).not.toMatch(/48\s?h/);
});

// Document 15 §100 : un rendez-vous annulé après paiement garde ses fonds en retenue tant que le
// remboursement n'est pas enregistré ; l'écran ne le propose pas à la libération.
it('ne compte pas un rendez-vous annulé à rembourser comme libérable', async () => {
  mocks.get.mockResolvedValue({ data: [{ ...row('dddddddd', 6_000, past, false), awaiting_refund: true }, row('bbbbbbbb', 4_000, past, false)] });
  renderSection();

  expect(await screen.findByText('Annulé, à rembourser')).toBeInTheDocument();
  expect(screen.getByText("Bloqué jusqu'à l'enregistrement du remboursement")).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Libérer manuellement \(1\)/ })).toBeEnabled();
  expect(screen.getAllByText('Prêt')).toHaveLength(1);
});
