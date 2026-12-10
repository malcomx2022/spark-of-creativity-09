import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import PayoutsSection from './PayoutsSection';

// Document 15 §91 : un paiement remboursé en partie disparaissait des revenus du praticien (requête `status=paid`),
// alors que sa part non remboursée reste dans le solde calculé par l'API.
const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/lib/api', async (original) => ({ ...(await original<typeof import('@/lib/api')>()), api: { get: mocks.get }, onTableChange: () => () => undefined }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const now = new Date().toISOString();
const base = { fees_amount: 0, gateway_fees_amount: 0, payout_status: 'ready', created_at: now, appointment_practitioner_id: 'pr-1', appointment_id: 'a' };
const paid = { ...base, id: 'p1', amount: 10000, commission_amount: 1500, net_amount: 8500, status: 'paid', refunded_amount: 0, net_refunded: 0 };
const partial = { ...base, id: 'p2', amount: 20000, commission_amount: 3000, net_amount: 17000, status: 'partially_refunded', refunded_amount: 5000, net_refunded: 4250 };

it('compte la part non remboursée d’un paiement remboursé en partie', async () => {
  mocks.get.mockImplementation(async (path: string, opts?: { query?: { status?: string } }) => {
    if (path === '/payments') return [paid, partial].filter((p) => (opts?.query?.status ?? '').split(',').includes(p.status));
    if (path === '/finance/me/balance') return { balance_available: 21250, balance_pending: 0, balance_on_hold: 0, currency: 'XOF', last_payout_at: null };
    return [];
  });
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PayoutsSection practitionerId="pr-1" /></QueryClientProvider>);
  expect(await screen.findByText('2 paiement(s)')).toBeInTheDocument();
  const net = screen.getByText('Total revenus nets').closest('[class*="card"], div')!.parentElement!;
  expect(within(net).getByText(/21\s?250/)).toBeInTheDocument();
  expect(mocks.get).toHaveBeenCalledWith('/payments', expect.objectContaining({ query: expect.objectContaining({ status: 'paid,partially_refunded' }) }));
});

// Document 15 §92 : les totaux portaient sur la page affichée du tableau (20 paiements), pas sur tous les revenus.
it('calcule les totaux sur tous les paiements, pas sur la page du tableau', async () => {
  const many = Array.from({ length: 25 }, (_, i) => ({ ...paid, id: `m${i}`, created_at: new Date(Date.now() - i * 60_000).toISOString() }));
  mocks.get.mockImplementation(async (path: string) => {
    if (path === '/payments') return many;
    if (path === '/finance/me/balance') return { balance_available: 212500, balance_pending: 0, balance_on_hold: 0, currency: 'XOF', last_payout_at: null };
    return [];
  });
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PayoutsSection practitionerId="pr-1" /></QueryClientProvider>);
  expect(await screen.findByText('25 paiement(s)')).toBeInTheDocument();
  const net = screen.getByText('Total revenus nets').closest('[class*="card"], div')!.parentElement!;
  expect(within(net).getByText(/212\s?500/)).toBeInTheDocument();
  // Le tableau reste paginé : 20 lignes et un bouton pour la suite.
  expect(screen.getByRole('button', { name: 'Voir plus' })).toBeInTheDocument();
  expect(screen.getAllByRole('row')).toHaveLength(21);
});
