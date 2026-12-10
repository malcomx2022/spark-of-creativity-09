import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { api } from '@/lib/api';
import { GroupSessionCard } from '@/components/coach/GroupSessionCard';
import { orderCoachSessions, useCoachGroupSessions, type GroupSessionRow } from '@/hooks/useGroupSessions';

// Document 15 §85 : le coach voit ses séances passées (GET /group-sessions/coach, tous statuts) et peut clôturer
// une séance qui a eu lieu (POST /group-sessions/:id/complete) ; sans clôture, ses revenus restaient à 0.
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  api: { get: vi.fn(), post: vi.fn() },
  onTableChange: () => () => undefined,
}));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn(), useToast: () => ({ toast: vi.fn() }) }));

const NOW = new Date('2026-12-10T12:00:00');
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.mocked(api.get).mockReset();
  vi.mocked(api.post).mockReset();
  vi.mocked(api.get).mockResolvedValue({ participants_paid: 2, participants_pending: 0 });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const base: GroupSessionRow = {
  id: 's1', coach_id: 'c1', session_name: 'Yoga matinal', session_type: 'groupe', description: '',
  max_participants: 10, min_participants: 2, current_participants: 2, scheduled_date: '2026-12-09',
  start_time: '08:00', end_time: '09:00', price_per_person: 10000, location: 'Cotonou', status: 'confirmee',
  created_at: '2026-12-01T00:00:00Z',
};
const card = (s: Partial<GroupSessionRow>) => ({ ...base, ...s, current_participants: s.current_participants ?? 2, status: s.status ?? 'confirmee' });

function wrap(children: ReactNode, client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

it('séance passée encore ouverte : « Clôturer la séance » remplace confirmer et modifier', async () => {
  const onComplete = vi.fn();
  const user = userEvent.setup();
  render(wrap(<GroupSessionCard isCoachView session={card({ status: 'planifiee' })} onComplete={onComplete} onConfirm={vi.fn()} onEdit={vi.fn()} onCancel={vi.fn()} />));
  expect(screen.queryByRole('button', { name: 'Confirmer' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Modifier' })).not.toBeInTheDocument();
  // Une séance qui n'a pas eu lieu peut encore être annulée (remboursements).
  expect(screen.getByRole('button', { name: 'Annuler' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Clôturer la séance' }));
  expect(onComplete).toHaveBeenCalledWith('s1');
});

it('séance à venir ou déjà terminée : pas de clôture proposée', () => {
  const { rerender } = render(wrap(<GroupSessionCard isCoachView session={card({ scheduled_date: '2026-12-11', status: 'planifiee' })} onComplete={vi.fn()} onConfirm={vi.fn()} />));
  expect(screen.queryByRole('button', { name: 'Clôturer la séance' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Confirmer' })).toBeInTheDocument();
  rerender(wrap(<GroupSessionCard isCoachView session={card({ status: 'terminee' })} onComplete={vi.fn()} />));
  expect(screen.queryByRole('button', { name: 'Clôturer la séance' })).not.toBeInTheDocument();
  expect(screen.getByText('Terminée')).toBeInTheDocument();
});

it('ordre : séances à clôturer, puis à venir (la plus proche d’abord), puis historique récent d’abord', () => {
  const rows = [
    { ...base, id: 'old-done', scheduled_date: '2026-11-01', status: 'terminee' as const },
    { ...base, id: 'next-week', scheduled_date: '2026-12-17', status: 'planifiee' as const },
    { ...base, id: 'to-close', scheduled_date: '2026-12-09', status: 'confirmee' as const },
    { ...base, id: 'tomorrow', scheduled_date: '2026-12-11', status: 'confirmee' as const },
    { ...base, id: 'recent-cancel', scheduled_date: '2026-12-05', status: 'annulee' as const },
  ];
  expect(orderCoachSessions(rows, NOW).map((s) => s.id)).toEqual(['to-close', 'tomorrow', 'next-week', 'recent-cancel', 'old-done']);
});

it('le tableau de bord lit /group-sessions/coach et la clôture recharge séances et revenus', async () => {
  vi.mocked(api.get).mockResolvedValue({ data: [base], count: 1 });
  vi.mocked(api.post).mockResolvedValue({ ...base, status: 'terminee' });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const { result } = renderHook(() => useCoachGroupSessions(true), { wrapper: ({ children }) => wrap(children, client) });
  await waitFor(() => expect(result.current.sessions).toHaveLength(1));
  expect(api.get).toHaveBeenCalledWith('/group-sessions/coach', { query: { page: 0, limit: 100 } });

  await act(() => result.current.completeSessionAsync('s1'));
  expect(api.post).toHaveBeenCalledWith('/group-sessions/s1/complete', {});
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['group-sessions'] });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['coach-stats'] });
});
