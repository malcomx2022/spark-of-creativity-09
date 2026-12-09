import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TriageHistory } from '../TriageHistory';

const mocks = vi.hoisted(() => ({ get: vi.fn(), del: vi.fn(), toast: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: { get: mocks.get, delete: mocks.del }, errorMessage: (_e: unknown, fallback: string) => fallback }));
vi.mock('@/hooks/use-toast', () => ({ toast: mocks.toast }));
vi.mock('@/hooks/useAuthUser', () => ({ useAuthUser: () => ({ data: { id: 'patient-1' } }) }));

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

const row = (id: string, score: number, urgency_level: string) => ({
  id, user_id: 'patient-1', score, urgency_level, message: 'm', recommendations: null, answers: null, created_at: '2026-12-01T10:00:00Z',
});

// Document 15 §65 : l'historique affichait « /25 » en dur, alors que le barème atteint 37 (« 30/25 »).
it('scores et moyenne rapportés au score maximal renvoyé par l’API', async () => {
  mocks.get.mockResolvedValue({
    data: [row('a', 30, 'immediate'), row('b', 4, 'non-urgent')],
    stats: { total: 2, distribution: { immediate: 1, 'non-urgent': 1 }, avgScore: 17, maxScore: 37 },
  });
  render(<QueryClientProvider client={new QueryClient()}><TriageHistory open onOpenChange={() => {}} /></QueryClientProvider>);

  expect(await screen.findByText('Score: 30/37')).toBeInTheDocument();
  expect(screen.getByText('Score: 4/37')).toBeInTheDocument();
  expect(screen.getByText('17.0/37')).toBeInTheDocument();
  expect(screen.queryByText(/\/25\b/)).not.toBeInTheDocument();
  expect(mocks.get).toHaveBeenCalledWith('/triage/history');
});
