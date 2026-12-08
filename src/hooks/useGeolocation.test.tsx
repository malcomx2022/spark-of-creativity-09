import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useGeolocation } from './useGeolocation';
import { GEOLOCATION_STORAGE_KEY } from '@/lib/geolocation-storage';

type Success = (position: GeolocationPosition) => void;
const geolocation = { getCurrentPosition: vi.fn(), watchPosition: vi.fn(), clearWatch: vi.fn() };

function reading(accuracy: number, latitude = 6.37) {
  return { coords: { latitude, longitude: 2.39, accuracy, altitude: null, altitudeAccuracy: null, heading: null, speed: null }, timestamp: Date.now() } as GeolocationPosition;
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  Object.defineProperty(navigator, 'geolocation', { value: geolocation, configurable: true });
});
afterEach(() => vi.useRealTimers());

it('garde la position dans l’onglet seulement, sans l’écrire dans la console', () => {
  const log = vi.spyOn(console, 'log');
  geolocation.getCurrentPosition.mockImplementation((success: Success) => success(reading(10)));
  const { result } = renderHook(() => useGeolocation());
  act(() => result.current.requestPosition());
  expect(result.current.position).toMatchObject({ latitude: 6.37, accuracy: 10 });
  expect(sessionStorage.getItem(GEOLOCATION_STORAGE_KEY)).toContain('6.37');
  expect(localStorage.length).toBe(0);
  expect(log).not.toHaveBeenCalled();
  log.mockRestore();
});

it('transmet les options du hook à la première mesure', () => {
  const { result } = renderHook(() => useGeolocation({ enableHighAccuracy: false, maximumAge: 60_000, timeout: 5_000 }));
  act(() => result.current.requestPosition());
  expect(geolocation.getCurrentPosition).toHaveBeenCalledWith(expect.any(Function), expect.any(Function), { enableHighAccuracy: false, maximumAge: 60_000, timeout: 5_000 });
});

it('affine une précision moyenne puis garde la meilleure mesure', () => {
  vi.useFakeTimers();
  const readings = [reading(40, 6.1), reading(15, 6.2)];
  geolocation.getCurrentPosition.mockImplementation((success: Success) => success(readings.shift() ?? reading(30)));
  const { result } = renderHook(() => useGeolocation());
  act(() => result.current.requestPosition());
  expect(result.current.isRefining).toBe(true);
  act(() => { vi.advanceTimersByTime(1000); });
  expect(geolocation.getCurrentPosition).toHaveBeenCalledTimes(2);
  expect(result.current.position).toMatchObject({ latitude: 6.2, accuracy: 15 });
  expect(result.current.isRefining).toBe(false);
});

it('n’envoie plus de mesure après la fermeture de l’écran', () => {
  vi.useFakeTimers();
  geolocation.getCurrentPosition.mockImplementation((success: Success) => success(reading(40)));
  const { result, unmount } = renderHook(() => useGeolocation());
  act(() => result.current.requestPosition());
  unmount();
  act(() => { vi.advanceTimersByTime(5000); });
  expect(geolocation.getCurrentPosition).toHaveBeenCalledTimes(1);
});

it('en suivi continu, accepte chaque position sans relancer de mesure', () => {
  let watch: Success | null = null;
  geolocation.watchPosition.mockImplementation((success: Success) => { watch = success; return 3; });
  const { result, unmount } = renderHook(() => useGeolocation({ watchPosition: true }));
  act(() => { watch?.(reading(40, 6.1)); });
  act(() => { watch?.(reading(35, 6.2)); });
  expect(geolocation.getCurrentPosition).not.toHaveBeenCalled();
  expect(result.current.position).toMatchObject({ latitude: 6.2 });
  unmount();
  expect(geolocation.clearWatch).toHaveBeenCalledWith(3);
});
