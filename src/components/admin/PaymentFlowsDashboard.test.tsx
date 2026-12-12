import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PaymentFlowsDashboard } from './PaymentFlowsDashboard';

// Document 15 §95 : les reversements en cours étaient cherchés parmi les 100 derniers reversements ;
// un reversement bloqué plus ancien disparaissait du suivi.
const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/lib/api', async (original) => ({ ...(await original<typeof import('@/lib/api')>()), api: { get: mocks.get }, onTableChange: () => () => undefined }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const payout = (n: number, status: string) => ({
  id: `po-${n}`, practitioner_id: `pr${String(n).padStart(6, '0')}-aaaa`, amount: 10000 + n, currency: 'XOF', status,
  payment_method: 'mtn', created_at: new Date(Date.UTC(2026, 11, 1) - n * 3_600_000).toISOString(), processed_at: null,
});

it('affiche un reversement envoyé plus ancien que les 100 derniers reversements', async () => {
  // Du plus récent au plus ancien : 120 reversements terminés, puis un reversement resté « envoyé ».
  const all = [...Array.from({ length: 120 }, (_, i) => payout(i, 'completed')), payout(500, 'sent')];
  mocks.get.mockImplementation(async (path: string, opts?: { query?: { status?: string; limit?: number } }) => {
    if (path === '/admin/finance/payouts') {
      const statuses = opts?.query?.status?.split(',');
      const rows = all.filter((p) => !statuses || statuses.includes(p.status));
      return { data: rows.slice(0, opts?.query?.limit ?? 20), count: rows.length };
    }
    if (path === '/admin/finance/payments') return { data: [], count: 0 };
    return [];
  });
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PaymentFlowsDashboard /></QueryClientProvider>);
  expect(await screen.findByText(/10\D?500/)).toBeInTheDocument();
  expect(screen.queryByText('Aucun reversement actif')).not.toBeInTheDocument();
  expect(mocks.get).toHaveBeenCalledWith('/admin/finance/payouts', { query: { status: 'planned,sent', limit: 25 } });
});
