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

it('accès refusé : le statut change, sans position, et le praticien voit comment l’autoriser', async () => {
  geolocation.getCurrentPosition.mockImplementationOnce((_success: Success, error?: (e: GeolocationPositionError) => void) => error?.({ code: 1, message: 'denied' } as GeolocationPositionError));
  renderControl('preparing');
  await userEvent.setup().click(screen.getByRole('button', { name: /Je suis en route/ }));
  await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith('/appointments/rdv-1/practitioner-status', { status: 'en_route' }));
  expect(await screen.findByText(/accès à la localisation est refusé/)).toBeInTheDocument();
  expect(screen.getByText(/Service de localisation/)).toBeInTheDocument();
  // Une seule demande : un refus n'est pas suivi d'une mesure approximative.
  expect(geolocation.getCurrentPosition).toHaveBeenCalledOnce();

  // Après autorisation dans les réglages, « Réessayer » envoie la position tout de suite.
  await userEvent.setup().click(screen.getByRole('button', { name: /Réessayer de partager/ }));
  await waitFor(() => expect(mocks.patch).toHaveBeenLastCalledWith('/appointments/rdv-1/practitioner-status', { status: 'en_route', latitude: 6.36, longitude: 2.38 }));
  await waitFor(() => expect(screen.queryByText(/accès à la localisation est refusé/)).toBeNull());
});

it('GPS lent au départ : position approximative récente, sans second envoi immédiat', async () => {
  geolocation.getCurrentPosition.mockImplementationOnce((_success: Success, error?: (e: GeolocationPositionError) => void) => error?.({ code: 3, message: 'timeout' } as GeolocationPositionError));
  geolocation.getCurrentPosition.mockImplementationOnce((success: Success, _error?: unknown, options?: PositionOptions) => {
    expect(options).toMatchObject({ enableHighAccuracy: false, maximumAge: 60_000 });
    success(position(6.35, 2.37));
  });
  renderControl('preparing');
  await userEvent.setup().click(screen.getByRole('button', { name: /Je suis en route/ }));
  await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith('/appointments/rdv-1/practitioner-status', { status: 'en_route', latitude: 6.35, longitude: 2.37 }));
  await waitFor(() => expect(watchCallback).not.toBeNull());
  await act(async () => { watchCallback?.(position(6.351, 2.371)); });
  expect(mocks.patch).toHaveBeenCalledOnce();
});

it('à l’arrêt, relance la position à chaque intervalle et compte le trajet comme une activité', async () => {
  vi.useFakeTimers();
  localStorage.removeItem('domicares.last-activity');
  renderControl('en_route');
  await act(async () => { await vi.advanceTimersByTimeAsync(POSITION_UPDATE_INTERVAL_MS); });
  expect(geolocation.getCurrentPosition).toHaveBeenCalledOnce();
  expect(mocks.patch).toHaveBeenCalledWith('/appointments/rdv-1/practitioner-status', { status: 'en_route', latitude: 6.36, longitude: 2.38 });
  expect(Number(localStorage.getItem('domicares.last-activity'))).toBeGreaterThan(0);
});

it('au retour sur la page, envoie la position sans attendre l’intervalle', async () => {
  renderControl('en_route');
  await act(async () => { watchCallback?.(position(6.30, 2.30)); });
  expect(mocks.patch).toHaveBeenCalledOnce();
  await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
  expect(mocks.patch).toHaveBeenCalledTimes(2);
});

it('garde l’écran allumé pendant le trajet seulement', async () => {
  const release = vi.fn(async () => undefined);
  const request = vi.fn(async () => ({ released: false, release }));
  Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
  const view = renderControl('en_route');
  await waitFor(() => expect(request).toHaveBeenCalledWith('screen'));
  view.unmount();
  await waitFor(() => expect(release).toHaveBeenCalled());
  Reflect.deleteProperty(navigator, 'wakeLock');
});
