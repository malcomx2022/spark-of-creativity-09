import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CoachPayoutsSection from './CoachPayoutsSection';

// Document 15 §93 : seules les 100 séances les plus récentes du coach étaient lues ; les paiements
// des séances plus anciennes disparaissaient de ses revenus.
const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/lib/api', async (original) => ({ ...(await original<typeof import('@/lib/api')>()), api: { get: mocks.get }, onTableChange: () => () => undefined }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const session = (n: number) => ({ id: uuid(n), session_name: `Séance ${n}`, price_per_person: 5000, scheduled_date: '2026-12-01' });
const now = new Date().toISOString();
const payment = (n: number) => ({
  id: `p${n}`, appointment_id: `group_session_${uuid(n)}_${uuid(9000 + n)}`, patient_id: uuid(9000 + n), status: 'paid', created_at: now,
  amount: 5000, commission_amount: 750, net_amount: 4250, refunded_amount: 0, net_refunded: 0, payout_status: 'pending',
});

it('compte les paiements des séances au-delà des 100 plus récentes', async () => {
  // 101 séances : la première page en contient 100, la séance n° 101 (la plus ancienne) est sur la deuxième.
  const all = Array.from({ length: 101 }, (_, i) => session(i + 1));
  mocks.get.mockImplementation(async (path: string, opts?: { query?: { page?: number; limit?: number } }) => {
    if (path === '/group-sessions/coach') {
      const page = opts?.query?.page ?? 0;
      const limit = opts?.query?.limit ?? 50;
      return { data: all.slice(page * limit, (page + 1) * limit), count: all.length };
    }
    if (path === '/payments') return [payment(1), payment(101)];
    if (path === '/finance/me/balance') return { balance_available: 8500, balance_pending: 0, balance_on_hold: 0, currency: 'XOF', last_payout_at: null };
    return [];
  });
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CoachPayoutsSection coachId="coach-1" coachName="Coach" /></QueryClientProvider>);
  const card = (await screen.findByText('Revenus séances')).closest('[class*="card"], div')!.parentElement!;
  expect(await within(card).findByText('2 paiements')).toBeInTheDocument();
  expect(within(card).getByText(/8\s?500/)).toBeInTheDocument();
  expect(mocks.get).toHaveBeenCalledWith('/group-sessions/coach', { query: { page: 1, limit: 100 } });
});
