import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import AdminDashboard from './AdminDashboard';

// Document 15 §89 : l'API crée les alertes KYC des administrateurs avec le type `kyc` ; l'espace administrateur
// cherchait `kyc_pending` parmi les 50 dernières notifications : badge toujours absent, alertes jamais lues.
const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('@/lib/api', async (original) => ({
  ...(await original<typeof import('@/lib/api')>()),
  api: { get: mocks.get, post: mocks.post },
  onTableChange: () => () => undefined,
}));
vi.mock('@/hooks/useAdminRole', () => ({ useIsAdmin: () => ({ isAdmin: true, isLoading: false, role: 'admin' }) }));
vi.mock('@/hooks/useAdminStats', () => ({ useAdminStats: () => ({ data: undefined }) }));
vi.mock('@/hooks/useAuthUser', () => ({ useAuthUser: () => ({ data: { id: 'admin-1', email: 'admin@domicares.test' } }) }));
vi.mock('@/hooks/useAcademy', () => ({ useAcademyEnabled: () => ({ data: false }) }));
vi.mock('@/components/Header', () => ({ default: () => null }));
vi.mock('@/components/admin/KYCQueue', () => ({ KYCQueue: () => <p>File KYC</p> }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const n = (id: string, type: string, is_read = false) => ({ id, user_id: 'admin-1', title: id, message: 'x', type, is_read, link: '/admin?tab=kyc', created_at: new Date().toISOString() });
// 50 notifications récentes d'autres types ; deux alertes KYC non lues plus anciennes, renvoyées par le filtre de type.
const recent = Array.from({ length: 50 }, (_, i) => n(`r${i}`, 'support_ticket_created'));
const kyc = [n('k1', 'kyc'), n('k2', 'kyc_pending')];
function mount(tab: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[`/admin?tab=${tab}`]}><AdminDashboard /></MemoryRouter></QueryClientProvider>);
}

it('compte les alertes KYC non lues au-delà des 50 dernières notifications', async () => {
  mocks.get.mockImplementation(async (_path: string, opts?: { query?: Record<string, unknown> }) => (opts?.query?.types ? kyc : recent));
  mount('dashboard');
  const tab = screen.getByRole('tab', { name: /KYC/ });
  await waitFor(() => expect(within(tab).getByText('2')).toBeInTheDocument());
  expect(mocks.get).toHaveBeenCalledWith('/notifications', { query: { limit: 200, unreadOnly: true, types: 'kyc,kyc_pending' } });
  expect(mocks.post).not.toHaveBeenCalled();
});

it('marque les alertes KYC comme lues à l’ouverture de l’onglet KYC', async () => {
  mocks.get.mockImplementation(async (_path: string, opts?: { query?: Record<string, unknown> }) => (opts?.query?.types ? kyc : recent));
  mocks.post.mockResolvedValue(undefined);
  mount('kyc');
  await waitFor(() => expect(mocks.post).toHaveBeenCalledTimes(2));
  expect(mocks.post).toHaveBeenCalledWith('/notifications/k1/read');
  expect(mocks.post).toHaveBeenCalledWith('/notifications/k2/read');
  expect(await screen.findByText('File KYC')).toBeInTheDocument();
});
