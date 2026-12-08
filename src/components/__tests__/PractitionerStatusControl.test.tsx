import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PractitionerStatusControl, POSITION_UPDATE_INTERVAL_MS } from '../PractitionerStatusControl';
import type { PractitionerTrackingStatus } from '@/types/appointment';

class FakeApiError extends Error { constructor(readonly status: number) { super(`HTTP ${status}`); } }
const mocks = vi.hoisted(() => ({ patch: vi.fn(), toast: vi.fn() }));
vi.mock('@/lib/api', () => ({
  api: { patch: mocks.patch },
  errorMessage: (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback),
  isApiError: (error: unknown) => error instanceof FakeApiError,
}));
vi.mock('@/hooks/use-toast', () => ({ toast: mocks.toast }));

type Success = (position: GeolocationPosition) => void;
let watchCallback: Success | null = null;
const geolocation = {
  getCurrentPosition: vi.fn((success: Success) => success(position(6.36, 2.38))),
  watchPosition: vi.fn((success: Success) => { watchCallback = success; return 7; }),
  clearWatch: vi.fn(),
};

function position(latitude: number, longitude: number) {
  return { coords: { latitude, longitude, accuracy: 10 }, timestamp: Date.now() } as GeolocationPosition;
}

beforeEach(() => {
  vi.clearAllMocks();
  watchCallback = null;
  mocks.patch.mockResolvedValue({});
  Object.defineProperty(navigator, 'geolocation', { value: geolocation, configurable: true });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

function renderControl(currentStatus: PractitionerTrackingStatus) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <PractitionerStatusControl appointmentId="rdv-1" currentStatus={currentStatus} patientName="Awa" patientAddress="Cotonou" appointmentTime="09:00" />
    </QueryClientProvider>,
  );
}

it('« Je suis en route » envoie la position, puis partage le trajet', async () => {
  renderControl('preparing');
  await userEvent.setup().click(screen.getByRole('button', { name: /Je suis en route/ }));
  await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith('/appointments/rdv-1/practitioner-status', { status: 'en_route', latitude: 6.36, longitude: 2.38 }));
  expect(await screen.findByText(/partagée avec le patient/)).toBeInTheDocument();
  expect(geolocation.watchPosition).toHaveBeenCalledOnce();
});

it('pendant le trajet, envoie au plus une position toutes les 30 secondes', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  renderControl('en_route');
  expect(watchCallback).not.toBeNull();
  await act(async () => { watchCallback?.(position(6.30, 2.30)); });
  await act(async () => { watchCallback?.(position(6.31, 2.31)); });
  await act(async () => { watchCallback?.(position(6.32, 2.32)); });
  expect(mocks.patch).toHaveBeenCalledTimes(1);
  vi.setSystemTime(Date.now() + POSITION_UPDATE_INTERVAL_MS);
  await act(async () => { watchCallback?.(position(6.33, 2.33)); });
  expect(mocks.patch).toHaveBeenCalledTimes(2);
  expect(mocks.patch).toHaveBeenLastCalledWith('/appointments/rdv-1/practitioner-status', { status: 'en_route', latitude: 6.33, longitude: 2.33 });
});

it('arrête le partage si le rendez-vous a avancé ou a été annulé', async () => {
  mocks.patch.mockRejectedValue(new FakeApiError(409));
  renderControl('en_route');
  await act(async () => { watchCallback?.(position(6.30, 2.30)); });
  await waitFor(() => expect(geolocation.clearWatch).toHaveBeenCalledWith(7));
});

it('ne partage pas la position avant le départ ni pendant la consultation', () => {
  renderControl('preparing');
  cleanup();
  renderControl('in_progress');
  expect(geolocation.watchPosition).not.toHaveBeenCalled();
});
