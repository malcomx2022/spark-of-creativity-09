import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useMapboxToken, usePublicConfig } from '@/hooks/usePublicConfig';
import { useAcademyEnabled } from '@/hooks/useAcademy';
import { AddressSearchInput } from '@/components/AddressSearchInput';

// GET /config/public : une seule requête et une seule entrée de cache pour tous les lecteurs (page d'accueil,
// carte, champs d'adresse, Academy), au lieu d'une clé par écran et d'un appel par champ d'adresse.
const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  api: { get: mocks.get },
}));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn(), useToast: () => ({ toast: vi.fn() }) }));
afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.clearAllMocks(); });

const config = { mapboxToken: 'pk.api', features: { feature_geolocation: true }, academyEnabled: true };
const wrapperFor = (client: QueryClient) => function Wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};

it('accueil, carte, Academy et deux champs d’adresse : une seule requête', async () => {
  vi.stubEnv('VITE_MAPBOX_TOKEN', '');
  mocks.get.mockResolvedValue(config);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = wrapperFor(client);

  const { result } = renderHook(() => ({
    features: usePublicConfig((c) => c.features).data,
    mapbox: useMapboxToken(),
    academy: useAcademyEnabled().data,
  }), { wrapper });
  render(<><AddressSearchInput label="Adresse 1" value="" onChange={vi.fn()} /><AddressSearchInput label="Adresse 2" value="" onChange={vi.fn()} /></>, { wrapper });

  await waitFor(() => expect(result.current.mapbox.mapboxToken).toBe('pk.api'));
  expect(result.current.features).toEqual({ feature_geolocation: true });
  expect(result.current.academy).toBe(true);
  expect(result.current.mapbox.isLoading).toBe(false);
  expect(screen.getByLabelText('Adresse 2')).toBeInTheDocument();
  expect(mocks.get).toHaveBeenCalledTimes(1);
  expect(mocks.get).toHaveBeenCalledWith('/config/public', { auth: false });
});

it('jeton intégré au build : la carte ne demande pas la configuration publique', () => {
  vi.stubEnv('VITE_MAPBOX_TOKEN', 'pk.build');
  const client = new QueryClient();
  const { result } = renderHook(() => useMapboxToken(), { wrapper: wrapperFor(client) });
  expect(result.current).toEqual({ mapboxToken: 'pk.build', isLoading: false, isError: false });
  expect(mocks.get).not.toHaveBeenCalled();
});

it('aucun jeton configuré : null une fois la configuration chargée', async () => {
  vi.stubEnv('VITE_MAPBOX_TOKEN', '');
  mocks.get.mockResolvedValue({ ...config, mapboxToken: null });
  const { result } = renderHook(() => useMapboxToken(), { wrapper: wrapperFor(new QueryClient()) });
  expect(result.current.isLoading).toBe(true);
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(result.current.mapboxToken).toBeNull();
});
