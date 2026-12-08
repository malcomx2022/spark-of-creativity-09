import type { ReactElement, ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useIdleTimeout } from '@/hooks/useIdleTimeout';
import { IDLE_ACTIVITY_KEY, resetIdleActivityForTests } from '@/lib/idle-activity';

// Document 15 §39 : l'inactivité se mesure sur tous les onglets qui partagent la session.
const mocks = vi.hoisted(() => ({
  signOut: vi.fn(async () => {}),
  navigate: vi.fn(),
  dismiss: vi.fn(),
  toast: vi.fn(),
}));
vi.mock('@/lib/api', () => ({ auth: { signOut: mocks.signOut } }));
vi.mock('react-router-dom', () => ({ useNavigate: () => mocks.navigate }));
vi.mock('@/hooks/use-toast', () => ({ toast: mocks.toast }));

const MINUTE = 60 * 1000;

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
}

const warningCalls = () => mocks.toast.mock.calls.filter(([options]) => options.title === 'Avertissement');

/** Activité dans un autre onglet : écriture de la clé partagée puis événement `storage`. */
function activityInOtherTab() {
  const now = String(Date.now());
  localStorage.setItem(IDLE_ACTIVITY_KEY, now);
  window.dispatchEvent(new StorageEvent('storage', { key: IDLE_ACTIVITY_KEY, newValue: now }));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-08T09:00:00Z'));
  localStorage.clear();
  resetIdleActivityForTests();
  mocks.toast.mockImplementation(() => ({ id: 't', dismiss: mocks.dismiss, update: vi.fn() }));
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
});

it('un onglet oublié ne déconnecte pas pendant que l’utilisateur travaille dans un autre', async () => {
  renderHook(() => useIdleTimeout(), { wrapper });
  await act(async () => { await vi.advanceTimersByTimeAsync(10 * MINUTE); });
  act(() => activityInOtherTab());
  await act(async () => { await vi.advanceTimersByTimeAsync(10 * MINUTE); });
  expect(mocks.signOut).not.toHaveBeenCalled();
  expect(warningCalls()).toHaveLength(0);
  // Sans nouvelle activité nulle part, la déconnexion a lieu 15 min après la dernière.
  await act(async () => { await vi.advanceTimersByTimeAsync(5 * MINUTE); });
  expect(mocks.signOut).toHaveBeenCalledTimes(1);
});

it('sans activité : avertissement avec « Rester connecté » à 14 min, déconnexion à 15 min', async () => {
  renderHook(() => useIdleTimeout(), { wrapper });
  await act(async () => { await vi.advanceTimersByTimeAsync(14 * MINUTE); });
  expect(warningCalls()).toHaveLength(1);
  const [options] = warningCalls()[0];
  expect(options.duration).toBe(MINUTE);
  expect((options.action as ReactElement<{ altText: string }>).props.altText).toBe('Rester connecté');
  expect(mocks.signOut).not.toHaveBeenCalled();
  await act(async () => { await vi.advanceTimersByTimeAsync(MINUTE); });
  expect(mocks.signOut).toHaveBeenCalledTimes(1);
  expect(mocks.navigate).toHaveBeenCalledWith('/', { replace: true });
});

it('« Rester connecté » prolonge la session de tous les onglets', async () => {
  renderHook(() => useIdleTimeout(), { wrapper });
  await act(async () => { await vi.advanceTimersByTimeAsync(14 * MINUTE + 30_000); });
  const [options] = warningCalls()[0];
  act(() => (options.action as ReactElement<{ onClick: () => void }>).props.onClick());
  expect(mocks.dismiss).toHaveBeenCalled();
  expect(Number(localStorage.getItem(IDLE_ACTIVITY_KEY))).toBe(Date.now());
  await act(async () => { await vi.advanceTimersByTimeAsync(10 * MINUTE); });
  expect(mocks.signOut).not.toHaveBeenCalled();
});

it('l’avertissement d’un onglet disparaît dès qu’un autre onglet redevient actif', async () => {
  renderHook(() => useIdleTimeout(), { wrapper });
  await act(async () => { await vi.advanceTimersByTimeAsync(14 * MINUTE + 10_000); });
  expect(warningCalls()).toHaveLength(1);
  act(() => activityInOtherTab());
  expect(mocks.dismiss).toHaveBeenCalled();
  await act(async () => { await vi.advanceTimersByTimeAsync(5 * MINUTE); });
  expect(mocks.signOut).not.toHaveBeenCalled();
});

it('l’activité locale est publiée aux autres onglets, au plus toutes les 5 s', async () => {
  renderHook(() => useIdleTimeout(), { wrapper });
  const start = Date.now();
  expect(Number(localStorage.getItem(IDLE_ACTIVITY_KEY))).toBe(start);
  await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  act(() => { document.dispatchEvent(new MouseEvent('mousemove')); });
  expect(Number(localStorage.getItem(IDLE_ACTIVITY_KEY))).toBe(start);
  await act(async () => { await vi.advanceTimersByTimeAsync(4000); });
  act(() => { document.dispatchEvent(new MouseEvent('mousemove')); });
  expect(Number(localStorage.getItem(IDLE_ACTIVITY_KEY))).toBe(start + 6000);
  // Une activité locale non encore publiée compte aussi pour cet onglet.
  await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
  act(() => { document.dispatchEvent(new KeyboardEvent('keydown')); });
  await act(async () => { await vi.advanceTimersByTimeAsync(15 * MINUTE - 1000); });
  expect(mocks.signOut).not.toHaveBeenCalled();
});
