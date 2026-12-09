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
