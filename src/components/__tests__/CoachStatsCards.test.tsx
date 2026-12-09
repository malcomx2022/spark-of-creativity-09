import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CoachStatsCards } from '../coach/CoachStatsCards';
import { useCoachStats } from '@/hooks/useCoachStats';

// Document 15 §62 : les indicateurs du coach viennent de GET /stats/coach. Le front ne recalcule plus les
// revenus avec un taux fixe de 63 % (37 % de commission) sur les 100 derniers éléments.

const mocks = vi.hoisted(() => ({ get: vi.fn(), off: vi.fn(), onTableChange: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: { get: mocks.get }, onTableChange: mocks.onTableChange }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.onTableChange.mockReturnValue(mocks.off);
});
afterEach(cleanup);

function Harness({ enabled = true }: { enabled?: boolean }) {
  const { data } = useCoachStats(enabled);
  return <CoachStatsCards stats={data} />;
}

function renderHarness(enabled = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <Harness enabled={enabled} />
    </QueryClientProvider>,
  );
}

const stats = { upcomingSessions: 1, upcomingAppointments: 2, totalParticipants: 7, revenueRate: 0.95, sessionsRevenue: 0, appointmentsRevenue: 19_000, totalRevenue: 19_000 };

it('affiche les revenus nets calculés par l’API, avec la commission configurée', async () => {
  mocks.get.mockResolvedValue(stats);
  renderHarness();

  // 2 consultations à 10 000 FCFA, 5 % de commission : 19 000 (le taux fixe de 63 % donnait 12 600).
  expect(await screen.findByText(/19\s000 FCFA/u)).toBeInTheDocument();
  expect(screen.getByText(/après 5 % de commission/)).toBeInTheDocument();
  expect(screen.queryByText(/12\s600/u)).toBeNull();
  expect(screen.getByText('3')).toBeInTheDocument();
  expect(screen.getByText('1 séances + 2 RDV')).toBeInTheDocument();
  expect(screen.getByText('7')).toBeInTheDocument();
  expect(mocks.get).toHaveBeenCalledWith('/stats/coach');
});

it('se rafraîchit quand un rendez-vous ou une séance change, et se désabonne', async () => {
  mocks.get.mockResolvedValue(stats);
  const view = renderHarness();
  await screen.findByText(/19\s000 FCFA/u);
  expect(mocks.onTableChange).toHaveBeenCalledWith(['appointments', 'group_sessions', 'group_session_participants'], expect.any(Function));

  mocks.get.mockResolvedValue({ ...stats, appointmentsRevenue: 28_500, totalRevenue: 28_500 });
  mocks.onTableChange.mock.calls[0][1]();
  expect(await screen.findByText(/28\s500 FCFA/u)).toBeInTheDocument();

  view.unmount();
  expect(mocks.off).toHaveBeenCalled();
});

it('sans profil coach chargé, n’appelle pas l’API et n’affiche pas de montant', () => {
  renderHarness(false);
  expect(mocks.get).not.toHaveBeenCalled();
  expect(screen.queryByText(/FCFA/)).toBeNull();
  expect(screen.getAllByText('—').length).toBeGreaterThan(0);
});
